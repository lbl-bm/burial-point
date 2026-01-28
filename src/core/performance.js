/**
 * 性能监控模块
 * 负责收集页面加载性能、资源加载性能等指标
 * 
 * 【面试重点】性能监控的完整方案：
 * 
 * 1. 传统性能指标（Navigation Timing API）
 *    - DNS 解析、TCP 连接、SSL 握手
 *    - TTFB、DOM 解析、页面加载
 * 
 * 2. Web Vitals 核心指标
 *    - LCP: 最大内容绘制
 *    - FID: 首次输入延迟
 *    - CLS: 累计布局偏移
 *    - FCP: 首次内容绘制
 *    - TTFB: 首字节时间
 * 
 * 3. 自定义指标
 *    - FSP: 首屏时间（使用 MutationObserver）
 *    - 长任务监控
 *    - 资源加载分析
 * 
 * 4. 内存监控（Chrome 独有）
 */

import { getLocationHref, getTimestamp } from "../utils/helpers";
import { eventBus } from "./eventBus";
import { 
  getWebVitals, 
  getResourceList, 
  observeLongTask, 
  getMemoryInfo,
  isCache 
} from "./webVitals";

/**
 * 【面试重点】收集资源加载性能数据
 * 
 * 关键点：
 * 1. 过滤 API 请求，只保留静态资源
 * 2. 判断资源是否来自缓存
 * 3. 收集资源大小和加载时间
 * 
 * @param {Performance} performance - 性能对象
 * @returns {Array} 资源性能数据数组
 */
function traceResourcePerformance(performance) {
  const resources = performance.getEntriesByType("resource");
  
  // 过滤 API 请求，只保留静态资源
  return resources
    .filter(resource => {
      return !['fetch', 'xmlhttprequest', 'beacon'].includes(resource.initiatorType);
    })
    .map((resource) => ({
      name: resource.name,
      initiatorType: resource.initiatorType,
      duration: Math.round(resource.duration),
      startTime: Math.round(resource.startTime),
      responseEnd: Math.round(resource.responseEnd),
      transferSize: resource.transferSize,
      encodedBodySize: resource.encodedBodySize,
      decodedBodySize: resource.decodedBodySize,
      // 【面试重点】判断资源是否来自缓存
      isCache: isCache(resource),
    }));
}

/**
 * 【面试重点】收集页面性能数据
 * 
 * 使用 Navigation Timing API Level 2，兼容 Level 1
 * 
 * @returns {Object|null} 性能指标对象
 */
function tracePerformance() {
  const performance = window.performance;
  if (!performance) return null;

  let metrics = {};

  // 【面试重点】优先使用 Navigation Timing API Level 2
  // 更准确、更详细的性能数据
  const navEntry = performance.getEntriesByType('navigation')[0];
  
  if (navEntry) {
    metrics = {
      // DNS解析时间
      dns: Math.round(navEntry.domainLookupEnd - navEntry.domainLookupStart),
      
      // TCP连接时间
      tcp: Math.round(navEntry.connectEnd - navEntry.connectStart),
      
      // SSL安全连接时间
      ssl: navEntry.secureConnectionStart > 0 
        ? Math.round(navEntry.connectEnd - navEntry.secureConnectionStart)
        : 0,
      
      // TTFB (Time To First Byte)
      ttfb: Math.round(navEntry.responseStart - navEntry.requestStart),
      
      // 响应时间
      response: Math.round(navEntry.responseEnd - navEntry.responseStart),
      
      // DOM解析时间
      dom: Math.round(navEntry.domInteractive - navEntry.responseEnd),
      
      // DOM Ready时间
      domReady: Math.round(navEntry.domContentLoadedEventEnd - navEntry.startTime),
      
      // 页面完全加载时间
      load: Math.round(navEntry.loadEventEnd - navEntry.startTime),
      
      // 资源加载时间
      resource: Math.round(navEntry.loadEventEnd - navEntry.domContentLoadedEventEnd),
      
      // 重定向时间
      redirect: Math.round(navEntry.redirectEnd - navEntry.redirectStart),
      
      // 重定向次数
      redirectCount: navEntry.redirectCount,
      
      // 页面大小
      pageSize: {
        transferSize: navEntry.transferSize,
        encodedBodySize: navEntry.encodedBodySize,
        decodedBodySize: navEntry.decodedBodySize,
      },
      
      // 导航类型
      navigationType: navEntry.type, // navigate, reload, back_forward, prerender
    };
  } 
  // 【面试重点】降级到 Level 1 API
  else if (performance.timing) {
    const timing = performance.timing;
    const navigationStart = timing.navigationStart;

    metrics = {
      dns: timing.domainLookupEnd - timing.domainLookupStart,
      tcp: timing.connectEnd - timing.connectStart,
      ssl: timing.secureConnectionStart
        ? timing.connectEnd - timing.secureConnectionStart
        : 0,
      ttfb: timing.responseStart - timing.requestStart,
      response: timing.responseEnd - timing.responseStart,
      dom: timing.domInteractive - timing.responseEnd,
      domReady: timing.domContentLoadedEventEnd - navigationStart,
      load: timing.loadEventEnd - navigationStart,
      resource: timing.loadEventStart - timing.domContentLoadedEventEnd,
      redirect: timing.redirectEnd - timing.redirectStart,
      redirectCount: performance.navigation ? performance.navigation.redirectCount : 0,
      pageSize: {},
    };
  }

  // 首次内容绘制 (FCP)
  metrics.firstContentfulPaint = getFirstPaintTime();

  return metrics;
}

/**
 * 获取首次绘制时间
 * @returns {number|null} FCP 时间
 */
function getFirstPaintTime() {
  const performance = window.performance;

  // 优先使用 Paint Timing API
  const paintMetrics = performance.getEntriesByType("paint");
  const firstPaint = paintMetrics.find(
    (entry) => entry.name === "first-contentful-paint"
  );
  if (firstPaint) {
    return Math.round(firstPaint.startTime);
  }

  // 降级使用传统方法（IE 特有）
  if (performance.timing && performance.timing.msFirstPaint) {
    return performance.timing.msFirstPaint - performance.timing.navigationStart;
  }

  return null;
}

/**
 * 处理并发送性能数据
 * @param {Object} data - 性能数据
 */
export function handleSendPerformance(data) {
  if (!data) return;

  const performanceData = {
    type: "performance",
    metrics: data,
    pageInfo: {
      url: getLocationHref(),
      title: document.title,
    },
    timestamp: getTimestamp(),
  };

  eventBus.emit("performance", performanceData);
}

/**
 * 【面试重点】初始化性能监控
 * 
 * 初始化流程：
 * 1. 收集传统性能指标（页面加载后）
 * 2. 收集 Web Vitals 指标
 * 3. 监控长任务
 * 4. 收集内存信息（如果支持）
 * 
 * @param {Object} options - 配置项
 */
export function initPerformance(options = {}) {
  // 等待页面加载完成
  window.addEventListener("load", () => {
    // 【面试重点】延迟执行以确保性能数据已经收集完成
    setTimeout(() => {
      // 收集传统页面性能数据
      const performanceMetrics = tracePerformance();
      if (performanceMetrics) {
        handleSendPerformance({
          subType: 'navigation',
          ...performanceMetrics,
        });
      }

      // 【面试重点】收集资源加载性能数据
      const resourceMetrics = traceResourcePerformance(window.performance);
      if (resourceMetrics && resourceMetrics.length > 0) {
        handleSendPerformance({
          subType: "resource",
          resources: resourceMetrics,
          // 统计信息
          summary: {
            total: resourceMetrics.length,
            cached: resourceMetrics.filter(r => r.isCache).length,
            totalSize: resourceMetrics.reduce((sum, r) => sum + (r.transferSize || 0), 0),
            totalDuration: Math.max(...resourceMetrics.map(r => r.responseEnd)),
          },
        });
      }

      // 【面试重点】收集内存信息（Chrome 独有）
      const memoryInfo = getMemoryInfo();
      if (memoryInfo) {
        handleSendPerformance({
          subType: 'memory',
          ...memoryInfo,
        });
      }
    }, 100); // 给浏览器一些时间完成最后的性能数据收集
  });

  // 【面试重点】收集 Web Vitals 核心指标
  // 这些指标是 Google 用于衡量用户体验的关键指标
  getWebVitals((metric) => {
    console.log('[BurialPoint] Web Vital:', metric.name, metric.value, metric.rating);
  });

  // 【面试重点】监听长任务
  // 长任务会阻塞主线程，影响用户体验
  if (options.observeLongTask !== false) {
    observeLongTask((task) => {
      handleSendPerformance({
        subType: "longtask",
        ...task,
      });
    });
  }
}

// 导出工具函数供外部使用
export { getResourceList, getMemoryInfo, isCache };
