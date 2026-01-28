/**
 * 前端监控埋点 SDK
 * 
 * 【面试重点】SDK 架构设计：
 * 
 * 1. 模块化设计
 *    - 核心模块：错误监控、性能监控、PV 监控、HTTP 监控
 *    - 辅助模块：用户行为栈、数据上报、白屏检测
 *    - 收集器：设备信息、网络信息、地理位置、用户行为
 * 
 * 2. 事件驱动
 *    - 使用 EventBus 解耦各模块
 *    - 统一的数据流向：收集 -> 处理 -> 上报
 * 
 * 3. 性能优先
 *    - 异步处理，不阻塞主线程
 *    - requestIdleCallback 空闲时执行
 *    - sendBeacon 可靠上报
 * 
 * 4. 用户体验
 *    - 用户行为栈帮助问题复现
 *    - Web Vitals 量化用户体验
 *    - 白屏检测及时发现问题
 */

import { DEFAULT_CONFIG } from "./common/constants";
import { initHttp } from "./core/http";
import { initPv } from "./core/pv";
import { initError } from "./core/error";
import { initPerformance, getResourceList, getMemoryInfo } from "./core/performance";
import { sendData } from "./core/sendData";
import { baseInfo } from "./core/base";

// 【新增】导入用户行为栈模块
import { breadcrumb, initBreadcrumb, BREADCRUMB_TYPES } from "./core/breadcrumb";

// 【新增】导入 Web Vitals 模块
import { 
  getWebVitals, 
  getFCP, 
  getLCP, 
  getFID, 
  getCLS, 
  getTTFB,
  getFirstScreenPaint,
  observeLongTask,
} from "./core/webVitals";

// 【新增】导入白屏检测模块
import { whiteScreen, initWhiteScreen } from "./core/whiteScreen";

// 导入收集器
import {
  DeviceCollector,
  NetworkCollector,
  GeoCollector,
  LoginCollector,
  BehaviorCollector,
  PageDurationCollector,
  AttributeTrackCollector,
} from "./collectors";

// 导入处理器
import {
  BehaviorProcessor,
  PerformanceProcessor,
  ErrorProcessor,
} from "./processors";

// 导入存储
import { LocalStorage, SessionStorage, CookieStorage } from "./storage";

// 导入上报服务
import { Reporter } from "./services/reporter";

// 导入性能监控方法
import {
  monitorPagePerformance,
  monitorResourceTiming,
} from "./utils/performance";

// 全局配置
let globalConfig = null;

/**
 * 初始化配置
 * @param {Object} config - 用户配置
 * @returns {boolean} - 初始化是否成功
 */
function initOptions(config = {}) {
  if (window.__BURIAL_INITIALIZED__) return false;

  // 合并默认配置和用户配置
  globalConfig = {
    ...DEFAULT_CONFIG,
    ...config,
  };

  // 将配置挂载到全局
  window.__BURIAL_OPTIONS__ = globalConfig;

  return true;
}

/**
 * 埋点SDK主类
 * 
 * 【面试重点】SDK 初始化流程：
 * 1. 配置合并与校验
 * 2. 基础信息收集
 * 3. 数据上报模块初始化
 * 4. 用户行为栈初始化
 * 5. 各监控模块初始化（错误、性能、PV、HTTP）
 * 6. 白屏检测初始化（可选）
 */
export class BurialPoint {
  constructor(config = {}) {
    // 初始化配置
    if (!initOptions(config)) {
      console.warn("BurialPoint已经初始化，请勿重复初始化");
      return;
    }

    // 初始化基础信息
    baseInfo.getInfo();

    // 【新增】初始化用户行为栈
    initBreadcrumb({
      maxBreadcrumbs: globalConfig.maxBreadcrumbs || 20,
      beforePushBreadcrumb: globalConfig.beforePushBreadcrumb,
    });

    // 初始化发送数据模块
    sendData.init({
      ...globalConfig,
      // 【新增】数据上报前的 Hook
      beforeDataReport: globalConfig.beforeDataReport,
      // 【新增】用户 ID 获取方法
      getUserId: globalConfig.getUserId,
    });

    // 初始化各个模块
    this.initModules();

    // 标记为已初始化
    window.__BURIAL_INITIALIZED__ = true;

    // 初始化存储
    this.initStorage();

    // 初始化处理器
    this.initProcessors();

    // 初始化上报服务
    this.initReporter();

    // 如果启用了属性追踪，初始化它
    if (globalConfig.attributeTrack.enabled) {
      this.initAttributeTrack();
      this._attributeTrackInitialized = true;
    }

    // 自动监控页面性能（如果配置中启用）
    if (globalConfig.autoMonitorPerformance) {
      this.monitorPerformance();
    }

    // 【新增】初始化白屏检测（如果配置中启用）
    if (globalConfig.enableWhiteScreen) {
      this.initWhiteScreenDetection();
    }

    console.log('[BurialPoint] SDK 初始化完成');
  }

  /**
   * 初始化各个模块
   * 
   * 【面试重点】模块初始化顺序：
   * 1. HTTP 监控 - 拦截网络请求
   * 2. PV 监控 - 监听路由变化
   * 3. 错误监控 - 全局错误捕获
   * 4. 性能监控 - 收集性能指标
   */
  initModules() {
    // 初始化HTTP监控
    initHttp();

    // 初始化PV监控
    initPv();

    // 初始化错误监控
    initError();

    // 【优化】初始化性能监控，传入配置
    initPerformance({
      observeLongTask: globalConfig.observeLongTask !== false,
    });
  }

  /**
   * 【新增】初始化白屏检测
   */
  initWhiteScreenDetection() {
    initWhiteScreen({
      containerElements: globalConfig.containerElements,
      skeletonProject: globalConfig.skeletonProject,
      skeletonSelector: globalConfig.skeletonSelector,
      onWhiteScreen: (result) => {
        console.warn('[BurialPoint] 检测到白屏:', result);
        // 可以在这里添加自定义处理逻辑
        if (typeof globalConfig.onWhiteScreen === 'function') {
          globalConfig.onWhiteScreen(result);
        }
      },
    });
  }

  // 初始化存储
  initStorage() {
    const { type, prefix, domain, secure } = globalConfig.storage;
    switch (type) {
      case "session":
        this.storage = new SessionStorage(prefix);
        break;
      case "cookie":
        this.storage = new CookieStorage(prefix, domain, secure);
        break;
      default:
        this.storage = new LocalStorage(prefix);
    }
  }

  // 初始化处理器
  initProcessors() {
    const { performance } = globalConfig;
    this.behaviorProcessor = new BehaviorProcessor(performance);
    this.performanceProcessor = new PerformanceProcessor(performance);
    this.errorProcessor = new ErrorProcessor(performance);
  }

  // 初始化上报服务
  initReporter() {
    this.reporter = new Reporter(globalConfig.report);
  }

  // 初始化收集器
  initCollectors() {
    // 初始化页面停留时间收集
    PageDurationCollector.start();

    // 监听用户行为
    document.addEventListener("click", this.handleUserBehavior.bind(this));
    document.addEventListener("input", this.handleUserBehavior.bind(this));
    document.addEventListener("scroll", this.handleUserBehavior.bind(this));

    // 监听错误
    window.addEventListener("error", this.handleError.bind(this));
    window.addEventListener("unhandledrejection", this.handleError.bind(this));
  }

  // 处理用户行为
  handleUserBehavior(event) {
    const behaviorData = BehaviorCollector.collect(event);
    const processedData = this.behaviorProcessor.process(behaviorData);
    if (processedData) {
      this.reporter.add(processedData);
    }
  }

  // 处理错误
  handleError(event) {
    const errorData = {
      error: event instanceof ErrorEvent ? event.error : event,
      browserInfo: DeviceCollector.collect(),
    };
    const processedData = this.errorProcessor.process(errorData);
    if (processedData) {
      this.reporter.add(processedData);
    }
  }

  /**
   * 手动上报错误
   * @param {Error|string} error - 错误对象或错误信息
   * @param {Object} extra - 额外信息
   */
  trackError(error, extra = {}) {
    const errorData = {
      type: "error",
      error: {
        name: error.name || "CustomError",
        message: error.message || error.toString(),
        stack: error.stack || new Error().stack,
      },
      extra,
      page: {
        url: window.location.href,
        title: document.title,
      },
      timestamp: new Date().toISOString(),
      sessionId: baseInfo.sessionId,
      deviceId: baseInfo.deviceId,
      browserInfo: DeviceCollector.collect(),
    };

    this.reporter.add(errorData);
    return errorData;
  }

  // 收集基础信息
  async collectBaseInfo() {
    const deviceInfo = DeviceCollector.collect();
    const networkInfo = await NetworkCollector.collect();
    const geoInfo = await GeoCollector.collect();

    return {
      device: deviceInfo,
      network: networkInfo,
      geo: geoInfo,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * 手动追踪事件
   * @param {string} eventName - 事件名称
   * @param {Object} data - 事件数据
   */
  track(eventName, data = {}) {
    if (!eventName) {
      console.warn("Event name is required for tracking");
      return;
    }

    const trackData = {
      type: "custom",
      eventName,
      data,
      timestamp: new Date().toISOString(),
      page: {
        url: window.location.href,
        title: document.title,
        referrer: document.referrer,
      },
      sessionId: baseInfo.sessionId,
      deviceId: baseInfo.deviceId,
    };

    this.reporter.add(trackData);
    return trackData;
  }

  /**
   * 追踪页面访问
   * @param {Object} pageData - 页面数据
   */
  trackPV(pageData = {}) {
    const pvData = {
      type: "pv",
      page: {
        url: window.location.href,
        title: document.title,
        referrer: document.referrer,
        ...pageData,
      },
      timestamp: new Date().toISOString(),
      sessionId: baseInfo.sessionId,
      deviceId: baseInfo.deviceId,
    };

    this.reporter.add(pvData);
    return pvData;
  }

  // 收集页面停留信息
  collectPageDuration() {
    return PageDurationCollector.collect();
  }

  /**
   * 监控页面性能
   */
  async monitorPerformance() {
    try {
      const performanceData = await monitorPagePerformance();
      if (performanceData) {
        const processedData = this.performanceProcessor.process({
          type: "performance",
          metrics: performanceData,
          page: {
            url: window.location.href,
            title: document.title,
          },
        });
        if (processedData) {
          this.reporter.add(processedData);
        }
      }
    } catch (error) {
      console.error("Performance monitoring failed:", error);
    }
  }

  // 手动上传数据
  async report(data) {
    if (!data) return;
    this.reporter.add(data);
  }

  // 立即上报所有数据
  async flush() {
    return this.reporter.flush();
  }

  // 初始化属性追踪
  initAttributeTrack() {
    const eventTypes = globalConfig.attributeTrack.eventTypes;

    eventTypes.forEach((eventType) => {
      document.addEventListener(
        eventType,
        (event) => {
          this.handleAttributeTrack(event);
        },
        true
      ); // 使用捕获阶段以确保能捕获到所有事件
    });
  }

  // 处理属性追踪事件
  handleAttributeTrack(event) {
    const trackData = AttributeTrackCollector.collect(event);
    if (trackData) {
      this.reporter.add(trackData);
    }
  }

  // 手动启用属性追踪
  enableAttributeTrack(config = {}) {
    globalConfig.attributeTrack = {
      ...globalConfig.attributeTrack,
      enabled: true,
      ...config,
    };

    // 如果已经初始化过，不再重复初始化
    if (!this._attributeTrackInitialized) {
      this.initAttributeTrack();
      this._attributeTrackInitialized = true;
    }

    return this;
  }

  // 禁用属性追踪
  disableAttributeTrack() {
    globalConfig.attributeTrack.enabled = false;
    return this;
  }

  // 销毁实例
  destroy() {
    document.removeEventListener("click", this.handleUserBehavior);
    document.removeEventListener("input", this.handleUserBehavior);
    document.removeEventListener("scroll", this.handleUserBehavior);
    window.removeEventListener("error", this.handleError);
    window.removeEventListener("unhandledrejection", this.handleError);

    // 移除属性追踪事件监听
    if (this._attributeTrackInitialized) {
      this.config.attributeTrack.eventTypes.forEach((eventType) => {
        document.removeEventListener(eventType, this.handleAttributeTrack);
      });
    }
  }

  // 添加收集登录信息的方法
  collectLoginInfo(loginData) {
    const loginInfo = LoginCollector.collect(loginData);
    this.reporter.add(loginInfo);
    return loginInfo;
  }
}

// 导出收集器
export {
  DeviceCollector,
  NetworkCollector,
  GeoCollector,
  BehaviorCollector,
  PageDurationCollector,
  LoginCollector,
  AttributeTrackCollector, // 半自动埋点功能导出
};

// 导出处理器
export { BehaviorProcessor, PerformanceProcessor, ErrorProcessor };

// 导出存储
export { LocalStorage, SessionStorage, CookieStorage };

// 导出上传方法
export { Reporter };

// 导出核心模块
export { initHttp, initPv, initError, initPerformance, sendData, baseInfo };

// 导出性能监控方法
export { monitorPagePerformance, monitorResourceTiming };

// 【新增】导出用户行为栈模块
export { breadcrumb, initBreadcrumb, BREADCRUMB_TYPES };

// 【新增】导出 Web Vitals 模块
export {
  getWebVitals,
  getFCP,
  getLCP,
  getFID,
  getCLS,
  getTTFB,
  getFirstScreenPaint,
  observeLongTask,
  getResourceList,
  getMemoryInfo,
};

// 【新增】导出白屏检测模块
export { whiteScreen, initWhiteScreen };
