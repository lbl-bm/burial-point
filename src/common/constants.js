// 常量定义

// 事件类型
export const EVENTTYPES = {
  // DOM事件
  CLICK: "click",
  INPUT: "input",
  CHANGE: "change",
  SCROLL: "scroll",
  MOUSEMOVE: "mousemove",
  KEYPRESS: "keypress",

  // 页面生命周期事件
  LOAD: "load",
  BEFOREUNLOAD: "beforeunload",
  UNLOAD: "unload",
  VISIBILITYCHANGE: "visibilitychange",

  // 错误事件
  ERROR: "error",
  UNHANDLEDREJECTION: "unhandledrejection",

  // 自定义事件
  CUSTOM: "custom",
};

// 发送事件类型
export const SENDTYPES = {
  // 用户行为
  BEHAVIOR: "behavior",

  // 性能数据
  PERFORMANCE: "performance",
  RESOURCE: "resource",

  // 错误数据
  ERROR: "error",
  REJECT: "reject",
  CONSOLEERROR: "console_error",

  // 用户信息
  LOGIN: "login",

  // 页面信息
  PV: "pv",
  DWELL: "dwell",

  // 设备信息
  DEVICE: "device",
  NETWORK: "network",
  GEO: "geo",

  // 半自动埋点
  ATTRIBUTE_TRACK: "attribute_track",
};

// 发送事件ID (Added from constant.js)
export const SENDID = {
  PAGE: "page", // 页面
  RESOURCE: "resource", // 资源
  SERVER: "server", // 请求
  CODE: "code", // 代码错误
  REJECT: "reject", // Promise拒绝
  CONSOLEERROR: "console.error", // 控制台错误
};

// 存储键
export const STORAGE_KEYS = {
  DEVICE_ID: "device_id",
  SESSION_ID: "session_id",
  USER_ID: "user_id",
  EVENTS: "events",
  PERFORMANCE: "performance",
};

// 页面加载类型
export const WEBPAGELOAD = {
  0: "navigate", // 普通导航
  1: "reload", // 刷新
  2: "back_forward", // 前进后退
  255: "reserved", // 其他方式
};

// SDK版本
export const SDK_VERSION = "1.1.0";

// 默认配置
export const DEFAULT_CONFIG = {
  // 数据存储配置
  storage: {
    type: "local", // local, session, cookie
    prefix: "burial_", // 存储前缀
    domain: null, // 存储域名
    secure: false, // 是否使用安全协议
  },
  // 数据上传配置
  report: {
    url: "/api/burial/report",
    batchSize: 10, // 每次上报的最大数据量
    batchWait: 1000, // 每次上报的最大等待时间
    retryTimes: 3, // 上传失败后重试次数
    retryDelay: 1000, // 上传失败后重试间隔时间
  },
  // 防抖节流性能配置
  performance: {
    throttleWait: 1000, // 节流时间
    debounceWait: 1000, // 防抖时间
  },
  // 属性追踪配置（半自动埋点）
  attributeTrack: {
    enabled: true, // 是否启用属性追踪
    eventTypes: ["click"], // 要监听的事件类型
    attributeName: "data-track", // 用于标记需要追踪的元素的属性名
  },
  // 是否自动监控页面性能
  autoMonitorPerformance: false,
  // 是否自动收集错误信息
  autoCollectError: true,
  // 是否自动收集用户行为
  autoCollectBehavior: true,
  // 是否自动收集页面访问信息
  autoCollectPV: true,
  // 是否自动收集页面停留时间
  autoCollectDwell: true,
  // 忽略的错误类型
  ignoreErrors: [],
  // 忽略的请求URL
  ignoreRequests: [],
};

// 设备ID键
export const DEVICE_KEY = "_burial_device_id";

// 会话ID键
export const SESSION_KEY = "_burial_session_id";

// 会话存活时长(30分钟)
export const SESSION_EXPIRE_TIME = 1800000;

// 本地存储键
export const SDK_LOCAL_KEY = "_burial_local_key";

// SDK名称
export const SDK_NAME = "burial-point";
