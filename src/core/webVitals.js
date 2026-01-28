/**
 * Web Vitals 性能指标收集模块
 * 
 * 【面试重点】Web Vitals 是 Google 提出的核心网页性能指标：
 * 
 * 1. LCP (Largest Contentful Paint) - 最大内容绘制
 *    - 衡量页面主要内容的加载速度
 *    - 良好: < 2.5s, 需改进: 2.5s-4s, 差: > 4s
 * 
 * 2. FID (First Input Delay) - 首次输入延迟
 *    - 衡量页面交互响应性
 *    - 良好: < 100ms, 需改进: 100ms-300ms, 差: > 300ms
 * 
 * 3. CLS (Cumulative Layout Shift) - 累计布局偏移
 *    - 衡量视觉稳定性
 *    - 良好: < 0.1, 需改进: 0.1-0.25, 差: > 0.25
 * 
 * 4. FCP (First Contentful Paint) - 首次内容绘制
 *    - 衡量首次渲染任何内容的时间
 *    - 良好: < 1.8s, 需改进: 1.8s-3s, 差: > 3s
 * 
 * 5. TTFB (Time To First Byte) - 首字节时间
 *    - 衡量服务器响应速度
 *    - 良好: < 800ms, 需改进: 800ms-1800ms, 差: > 1800ms
 * 
 * 6. FSP (First Screen Paint) - 首屏时间【自定义指标】
 *    - 衡量首屏内容完全渲染的时间
 *    - 使用 MutationObserver 监听 DOM 变化计算
 */

import { eventBus } from './eventBus';
import { getTimestamp } from '../utils/helpers';

// 【面试重点】性能指标评级阈值
const THRESHOLDS = {
  LCP: { good: 2500, needsImprovement: 4000 },
  FID: { good: 100, needsImprovement: 300 },
  CLS: { good: 0.1, needsImprovement: 0.25 },
  FCP: { good: 1800, needsImprovement: 3000 },
  TTFB: { good: 800, needsImprovement: 1800 },
  FSP: { good: 2500, needsImprovement: 4000 },
};

/**
 * 【面试重点】获取指标评级
 * 根据 Google 的性能标准，将指标值分为三个等级：
 * - good: 良好
 * - needs-improvement: 需要改进
 * - poor: 差
 * 
 * @param {string} name - 指标名称
 * @param {number} value - 指标值
 * @returns {string} 评级结果
 */
function getRating(name, value) {
  const threshold = THRESHOLDS[name];
  if (!threshold) return 'unknown';
  
  if (value <= threshold.good) return 'good';
  if (value <= threshold.needsImprovement) return 'needs-improvement';
  return 'poor';
}

/**
 * 检测是否为 Safari 浏览器
 * 【面试重点】Safari 对某些 Performance API 支持不完善，需要特殊处理
 */
function isSafari() {
  return /Safari/.test(navigator.userAgent) && !/Chrome/.test(navigator.userAgent);
}

/**
 * 发送性能指标数据
 * @param {Object} metric - 指标数据
 */
function reportMetric(metric) {
  eventBus.emit('performance', {
    type: 'web-vital',
    subType: metric.name,
    ...metric,
    timestamp: getTimestamp(),
    pageUrl: window.location.href,
  });
}

// ==================== FCP 首次内容绘制 ====================

/**
 * 获取 FCP (First Contentful Paint)
 * 
 * 【面试重点】FCP 测量的是：
 * - 从页面开始加载到页面内容的任何部分在屏幕上完成渲染的时间
 * - "内容" 包括文本、图像、背景图像、<svg> 元素或非白色的 <canvas> 元素
 * 
 * 实现原理：
 * - 使用 PerformanceObserver 监听 'paint' 类型的性能条目
 * - 查找 name 为 'first-contentful-paint' 的条目
 * 
 * @param {Function} callback - 回调函数
 */
export function getFCP(callback) {
  // 检查浏览器是否支持 PerformanceObserver
  if (!window.PerformanceObserver) {
    console.warn('PerformanceObserver not supported');
    return;
  }

  try {
    const entryHandler = (list) => {
      for (const entry of list.getEntries()) {
        if (entry.name === 'first-contentful-paint') {
          observer.disconnect();
          const value = entry.startTime;
          callback({
            name: 'FCP',
            value: Math.round(value),
            rating: getRating('FCP', value),
          });
        }
      }
    };

    // 【面试重点】buffered: true 表示获取页面加载时已经发生的性能条目
    // 这样即使在页面加载后才注册 observer，也能获取到之前的数据
    const observer = new PerformanceObserver(entryHandler);
    observer.observe({ type: 'paint', buffered: true });
  } catch (e) {
    console.error('FCP observation failed:', e);
  }
}

// ==================== LCP 最大内容绘制 ====================

/**
 * 获取 LCP (Largest Contentful Paint)
 * 
 * 【面试重点】LCP 测量的是：
 * - 视口中最大的内容元素完成渲染的时间
 * - "最大内容" 通常是图片、视频或大块文本
 * - LCP 可能会多次触发，每次检测到更大的元素时都会更新
 * - 用户交互（点击、滚动、键盘输入）后停止报告
 * 
 * 实现原理：
 * - 使用 PerformanceObserver 监听 'largest-contentful-paint' 类型
 * 
 * @param {Function} callback - 回调函数
 */
export function getLCP(callback) {
  if (!window.PerformanceObserver) return;

  try {
    // 保存最后一次 LCP 值
    let lcpValue = 0;
    
    const entryHandler = (list) => {
      const entries = list.getEntries();
      // LCP 可能多次触发，取最后一次
      const lastEntry = entries[entries.length - 1];
      if (lastEntry) {
        lcpValue = lastEntry.startTime;
      }
    };

    const observer = new PerformanceObserver(entryHandler);
    observer.observe({ type: 'largest-contentful-paint', buffered: true });

    // 【面试重点】在以下情况停止收集 LCP：
    // 1. 用户与页面交互（点击、滚动、键盘输入）
    // 2. 页面隐藏
    const stopListening = () => {
      if (lcpValue > 0) {
        observer.disconnect();
        callback({
          name: 'LCP',
          value: Math.round(lcpValue),
          rating: getRating('LCP', lcpValue),
        });
      }
    };

    // 用户交互后停止收集
    ['keydown', 'click'].forEach((type) => {
      window.addEventListener(type, stopListening, { once: true, capture: true });
    });

    // 页面隐藏时停止收集
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        stopListening();
      }
    }, { once: true });

  } catch (e) {
    console.error('LCP observation failed:', e);
  }
}

// ==================== FID 首次输入延迟 ====================

/**
 * 获取 FID (First Input Delay)
 * 
 * 【面试重点】FID 测量的是：
 * - 用户第一次与页面交互到浏览器实际能够开始处理事件的时间
 * - 只测量"第一次"交互，因为第一印象最重要
 * - FID 只能在用户真正与页面交互时测量
 * 
 * 【为什么会有延迟？】
 * - 主线程正在执行其他任务（如解析 JS、执行长任务）
 * - 浏览器无法立即响应用户输入
 * 
 * 实现原理：
 * - processingStart: 浏览器开始处理事件的时间
 * - startTime: 事件发生的时间
 * - FID = processingStart - startTime
 * 
 * @param {Function} callback - 回调函数
 */
export function getFID(callback) {
  if (!window.PerformanceObserver) return;

  try {
    const entryHandler = (entryList) => {
      const entries = entryList.getEntries();
      const firstInput = entries[0];
      
      if (firstInput) {
        observer.disconnect();
        // 【面试重点】FID 计算公式
        const value = firstInput.processingStart - firstInput.startTime;
        callback({
          name: 'FID',
          value: Math.round(value),
          rating: getRating('FID', value),
          // 附加信息：触发 FID 的事件类型
          eventType: firstInput.name,
        });
      }
    };

    const observer = new PerformanceObserver(entryHandler);
    observer.observe({ type: 'first-input', buffered: true });
  } catch (e) {
    console.error('FID observation failed:', e);
  }
}

// ==================== CLS 累计布局偏移 ====================

/**
 * 获取 CLS (Cumulative Layout Shift)
 * 
 * 【面试重点】CLS 测量的是：
 * - 页面整个生命周期中发生的所有意外布局偏移的累计值
 * - 布局偏移：可见元素从一帧到下一帧改变位置
 * - "意外" 指非用户交互（如点击）引起的偏移
 * 
 * 【为什么布局偏移是坏的？】
 * - 用户点击按钮时，按钮突然移动，导致误点击
 * - 正在阅读的文本突然跳动
 * 
 * 【面试重点】CLS 计算方式（会话窗口）：
 * - 将布局偏移分组为"会话窗口"
 * - 每个会话窗口：间隔不超过 1 秒，总时长不超过 5 秒
 * - CLS 取最大的会话窗口值
 * 
 * @param {Function} callback - 回调函数
 */
export function getCLS(callback) {
  if (!window.PerformanceObserver) return;

  try {
    let clsValue = 0;
    let sessionValue = 0;
    let sessionEntries = [];

    const entryHandler = (entryList) => {
      for (const entry of entryList.getEntries()) {
        // 【面试重点】只计算非用户输入引起的布局偏移
        // hadRecentInput 为 true 表示是用户交互引起的，应该忽略
        if (!entry.hadRecentInput) {
          const firstSessionEntry = sessionEntries[0];
          const lastSessionEntry = sessionEntries[sessionEntries.length - 1];

          // 【面试重点】会话窗口规则：
          // 1. 与上一条目间隔小于 1 秒
          // 2. 与会话第一条目间隔小于 5 秒
          if (
            sessionValue &&
            entry.startTime - lastSessionEntry.startTime < 1000 &&
            entry.startTime - firstSessionEntry.startTime < 5000
          ) {
            // 添加到当前会话
            sessionValue += entry.value;
            sessionEntries.push(entry);
          } else {
            // 开始新会话
            sessionValue = entry.value;
            sessionEntries = [entry];
          }

          // 取最大的会话窗口值
          if (sessionValue > clsValue) {
            clsValue = sessionValue;
          }
        }
      }
    };

    const observer = new PerformanceObserver(entryHandler);
    observer.observe({ type: 'layout-shift', buffered: true });

    // 页面隐藏时上报 CLS
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && clsValue > 0) {
        observer.disconnect();
        callback({
          name: 'CLS',
          value: clsValue.toFixed(4),
          rating: getRating('CLS', clsValue),
        });
      }
    }, { once: true });

  } catch (e) {
    console.error('CLS observation failed:', e);
  }
}

// ==================== TTFB 首字节时间 ====================

/**
 * 获取 TTFB (Time To First Byte)
 * 
 * 【面试重点】TTFB 测量的是：
 * - 从请求开始到接收到第一个字节的时间
 * - 包含：DNS 查询 + TCP 连接 + SSL 握手 + 请求发送 + 等待服务器响应
 * 
 * 【影响 TTFB 的因素】
 * - 服务器处理时间
 * - CDN 配置
 * - 网络延迟
 * 
 * @param {Function} callback - 回调函数
 */
export function getTTFB(callback) {
  try {
    // 使用 Navigation Timing API
    const navEntry = performance.getEntriesByType('navigation')[0];
    
    if (navEntry) {
      const value = navEntry.responseStart - navEntry.requestStart;
      callback({
        name: 'TTFB',
        value: Math.round(value),
        rating: getRating('TTFB', value),
      });
    } else if (performance.timing) {
      // 降级到旧版 API
      const value = performance.timing.responseStart - performance.timing.requestStart;
      callback({
        name: 'TTFB',
        value: Math.round(value),
        rating: getRating('TTFB', value),
      });
    }
  } catch (e) {
    console.error('TTFB measurement failed:', e);
  }
}

// ==================== FSP 首屏时间 ====================

/**
 * 首屏时间变量
 */
let firstScreenPaint = 0;
let isOnLoaded = false;
let fspTimer = null;
let fspObserver = null;
let fspEntries = [];

/**
 * 检查 DOM 元素是否在视口内
 * 
 * 【面试重点】首屏判定条件：
 * - 元素的 left 小于视口宽度
 * - 元素的 top 小于视口高度
 * 
 * @param {HTMLElement} dom - DOM 元素
 * @returns {boolean} 是否在视口内
 */
function isInScreen(dom) {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  
  if (!dom.getBoundingClientRect) return false;
  
  const rectInfo = dom.getBoundingClientRect();
  return rectInfo.left < viewportWidth && rectInfo.top < viewportHeight;
}

/**
 * 获取首屏渲染时间
 * 
 * 【面试重点】首屏时间计算原理：
 * - 遍历所有记录的 DOM 变化
 * - 取最大的 startTime 作为首屏完成时间
 * 
 * @returns {number} 首屏时间
 */
function getRenderTime() {
  let startTime = 0;
  fspEntries.forEach(entry => {
    if (entry.startTime > startTime) {
      startTime = entry.startTime;
    }
  });
  // 相对于页面导航开始的时间
  return startTime - performance.timing.navigationStart;
}

/**
 * 检查 DOM 变化并计算首屏时间
 * 
 * 【面试重点】使用 requestAnimationFrame 轮询检测：
 * - 在每一帧检查 document.readyState
 * - 当页面完全加载后，计算首屏时间
 * 
 * @param {Function} callback - 回调函数
 */
function checkDOMChange(callback) {
  cancelAnimationFrame(fspTimer);
  
  fspTimer = requestAnimationFrame(() => {
    if (document.readyState === 'complete') {
      isOnLoaded = true;
    }
    
    if (isOnLoaded) {
      // 取消 MutationObserver 监听
      if (fspObserver) {
        fspObserver.disconnect();
      }
      // 计算首屏时间
      firstScreenPaint = getRenderTime();
      fspEntries = [];
      
      if (callback && firstScreenPaint > 0) {
        callback(firstScreenPaint);
      }
    } else {
      // 继续检查
      checkDOMChange(callback);
    }
  });
}

/**
 * 获取 FSP (First Screen Paint) - 首屏时间
 * 
 * 【面试重点】首屏时间的计算原理：
 * 
 * 1. 使用 MutationObserver 监听 DOM 变化
 * 2. 对于每个新增的 DOM 节点，判断是否在首屏内
 * 3. 记录首屏内节点的渲染时间
 * 4. 当页面完全加载后，取最大的渲染时间作为首屏时间
 * 
 * 【为什么不用 load 事件？】
 * - load 事件包含所有资源加载完成的时间，不只是首屏
 * - 首屏时间应该只计算用户可见区域的内容
 * 
 * 【为什么使用 MutationObserver？】
 * - 可以精确监听 DOM 变化
 * - 可以记录每个节点的渲染时间
 * - 比 load 事件更准确地反映用户感知的加载速度
 * 
 * @param {Function} callback - 回调函数
 */
export function getFirstScreenPaint(callback) {
  // 【面试重点】使用 requestIdleCallback 在浏览器空闲时执行
  // 避免影响页面的关键渲染
  if ('requestIdleCallback' in window) {
    requestIdleCallback((deadline) => {
      if (deadline.timeRemaining() > 0) {
        observeFirstScreenPaint(callback);
      }
    });
  } else {
    observeFirstScreenPaint(callback);
  }
}

/**
 * 监听首屏 DOM 变化
 * 
 * 【面试重点】MutationObserver 配置说明：
 * - childList: 监听子节点的增删
 * - subtree: 监听整个子树
 * - characterData: 监听文本内容变化
 * - attributes: 监听属性变化
 * 
 * @param {Function} callback - 回调函数
 */
function observeFirstScreenPaint(callback) {
  // 需要忽略的 DOM 标签
  const ignoreDOMList = ['STYLE', 'SCRIPT', 'LINK', 'META'];
  
  fspObserver = new MutationObserver((mutationList) => {
    // 检查 DOM 变化
    checkDOMChange(callback);
    
    const entry = { children: [], startTime: 0 };
    
    for (const mutation of mutationList) {
      // 只处理有新增节点的变化
      if (mutation.addedNodes.length && isInScreen(mutation.target)) {
        for (const node of mutation.addedNodes) {
          // 忽略非元素节点和特定标签
          if (
            node.nodeType === 1 && // 元素节点
            !ignoreDOMList.includes(node.tagName) &&
            isInScreen(node)
          ) {
            entry.children.push(node);
          }
        }
      }
    }
    
    // 记录首屏内的 DOM 变化
    if (entry.children.length) {
      fspEntries.push(entry);
      // 【面试重点】使用 Date.now() 而不是 performance.now()
      // 因为需要和 navigationStart 对齐
      entry.startTime = Date.now();
    }
  });
  
  // 开始监听
  fspObserver.observe(document, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
  });
}

// ==================== 资源加载性能 ====================

/**
 * 【面试重点】判断资源是否来自缓存
 * 
 * 判断依据：
 * 1. transferSize === 0: 来自 Service Worker 缓存或内存缓存
 * 2. transferSize !== 0 && encodedBodySize === 0: 来自磁盘缓存 (304)
 * 
 * @param {PerformanceResourceTiming} entry - 资源性能条目
 * @returns {boolean} 是否来自缓存
 */
export function isCache(entry) {
  // transferSize 为 0 表示资源来自缓存（内存缓存或 Service Worker）
  // 或者 transferSize 不为 0 但 encodedBodySize 为 0 表示 304 响应
  return entry.transferSize === 0 || 
         (entry.transferSize !== 0 && entry.encodedBodySize === 0);
}

/**
 * 获取资源加载列表
 * 
 * 【面试重点】资源性能分析要点：
 * 1. 过滤 API 请求（fetch/xhr/beacon）
 * 2. 判断缓存命中情况
 * 3. 分析慢资源
 * 
 * @returns {Array} 资源列表
 */
export function getResourceList() {
  const entries = performance.getEntriesByType('resource');
  
  // 过滤掉 API 请求，只保留静态资源
  let list = entries.filter(entry => {
    return ['fetch', 'xmlhttprequest', 'beacon'].indexOf(entry.initiatorType) === -1;
  });
  
  // 添加缓存标识
  return list.map(entry => ({
    name: entry.name,
    initiatorType: entry.initiatorType,
    duration: Math.round(entry.duration),
    startTime: Math.round(entry.startTime),
    transferSize: entry.transferSize,
    encodedBodySize: entry.encodedBodySize,
    // 【面试重点】缓存命中判断
    isCache: isCache(entry),
  }));
}

// ==================== 长任务监控 ====================

/**
 * 监控长任务
 * 
 * 【面试重点】长任务的定义：
 * - 执行时间超过 50ms 的任务
 * - 长任务会阻塞主线程，导致页面卡顿
 * 
 * 【常见的长任务来源】
 * - 复杂的 JavaScript 计算
 * - 大量的 DOM 操作
 * - 同步的大文件解析
 * 
 * @param {Function} callback - 回调函数
 */
export function observeLongTask(callback) {
  if (!window.PerformanceObserver) return;

  try {
    const observer = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      entries.forEach((entry) => {
        callback({
          name: 'LongTask',
          value: Math.round(entry.duration),
          startTime: Math.round(entry.startTime),
          // 超过 100ms 的长任务应该关注
          rating: entry.duration > 100 ? 'poor' : 'needs-improvement',
        });
      });
    });
    
    observer.observe({ type: 'longtask', buffered: true });
    return observer;
  } catch (e) {
    console.error('Long Task observation failed:', e);
  }
}

// ==================== 内存信息 ====================

/**
 * 获取内存使用信息
 * 
 * 【面试重点】Chrome 独有的 API
 * - jsHeapSizeLimit: JS 堆大小限制
 * - totalJSHeapSize: 已分配的堆大小
 * - usedJSHeapSize: 活跃的堆大小
 * 
 * @returns {Object|null} 内存信息
 */
export function getMemoryInfo() {
  if (performance.memory) {
    return {
      jsHeapSizeLimit: performance.memory.jsHeapSizeLimit,
      totalJSHeapSize: performance.memory.totalJSHeapSize,
      usedJSHeapSize: performance.memory.usedJSHeapSize,
      // 内存使用率
      usageRatio: (performance.memory.usedJSHeapSize / performance.memory.jsHeapSizeLimit).toFixed(4),
    };
  }
  return null;
}

// ==================== 统一收集入口 ====================

/**
 * 收集所有 Web Vitals 指标
 * 
 * 【面试重点】Web Vitals 收集策略：
 * 1. Safari 兼容性处理：Safari 对某些 API 支持不完善，使用自定义实现
 * 2. 首屏时间：使用 MutationObserver 自定义计算
 * 3. 指标评级：根据 Google 标准自动评级
 * 
 * @param {Function} callback - 回调函数，每个指标收集完成后调用
 */
export function getWebVitals(callback) {
  // 【面试重点】Safari 浏览器兼容处理
  // Safari 对 web-vitals 库的某些功能支持不完善，使用自定义实现
  
  // 收集 FCP
  getFCP(res => {
    reportMetric(res);
    callback && callback(res);
  });
  
  // 收集 LCP
  getLCP(res => {
    reportMetric(res);
    callback && callback(res);
  });
  
  // 收集 FID
  getFID(res => {
    reportMetric(res);
    callback && callback(res);
  });
  
  // 收集 CLS
  getCLS(res => {
    reportMetric(res);
    callback && callback(res);
  });
  
  // 收集 TTFB
  window.addEventListener('load', () => {
    getTTFB(res => {
      reportMetric(res);
      callback && callback(res);
    });
  });
  
  // 【面试重点】收集首屏时间 FSP
  // 这是一个自定义指标，不是标准的 Web Vital
  // 但对于业务来说非常重要
  getFirstScreenPaint(res => {
    const data = {
      name: 'FSP',
      value: Math.round(res),
      rating: getRating('FSP', res),
    };
    reportMetric(data);
    callback && callback(data);
  });
}

export default {
  getFCP,
  getLCP,
  getFID,
  getCLS,
  getTTFB,
  getFirstScreenPaint,
  getWebVitals,
  getResourceList,
  observeLongTask,
  getMemoryInfo,
  isCache,
};
