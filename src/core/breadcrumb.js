/**
 * 用户行为栈模块 (Breadcrumb)
 * 
 * 【面试重点】用户行为栈的设计思想：
 * 1. 固定容量栈设计：防止内存溢出，采用 FIFO（先进先出）策略
 * 2. 行为分类：将用户行为分为 HTTP、CLICK、ROUTE、RESOURCE、CODEERROR 等类型
 * 3. 时间排序：按时间戳排序，便于问题回溯
 * 4. Hook 机制：支持自定义过滤，在添加行为前可以进行拦截和修改
 * 
 * 【应用场景】
 * - 错误上报时附带用户行为轨迹，帮助复现问题
 * - 用户行为分析，了解用户操作路径
 * - 性能问题定位，追踪导致性能问题的操作序列
 */

import { getTimestamp } from '../utils/helpers';

// 行为类型枚举
export const BREADCRUMB_TYPES = {
  HTTP: 'http',           // HTTP 请求（XHR/Fetch）
  CLICK: 'click',         // 用户点击
  ROUTE: 'route',         // 路由变化
  RESOURCE: 'resource',   // 资源加载
  CODEERROR: 'codeerror', // 代码错误
  CUSTOM: 'custom',       // 自定义行为
  CONSOLE: 'console',     // 控制台输出
  INPUT: 'input',         // 用户输入
  SCROLL: 'scroll',       // 页面滚动
};

// 事件类型到行为类型的映射
export const EVENT_TYPE_MAP = {
  xhr: BREADCRUMB_TYPES.HTTP,
  fetch: BREADCRUMB_TYPES.HTTP,
  click: BREADCRUMB_TYPES.CLICK,
  touchstart: BREADCRUMB_TYPES.CLICK,
  history: BREADCRUMB_TYPES.ROUTE,
  hashchange: BREADCRUMB_TYPES.ROUTE,
  resource: BREADCRUMB_TYPES.RESOURCE,
  error: BREADCRUMB_TYPES.CODEERROR,
  unhandledrejection: BREADCRUMB_TYPES.CODEERROR,
  console: BREADCRUMB_TYPES.CONSOLE,
  input: BREADCRUMB_TYPES.INPUT,
  scroll: BREADCRUMB_TYPES.SCROLL,
};

/**
 * 用户行为栈类
 * 
 * 【面试重点】核心设计：
 * 1. 单例模式：全局只有一个行为栈实例
 * 2. 容量限制：默认最多存储 20 条行为记录
 * 3. FIFO 策略：超出容量时，移除最早的记录
 * 4. Hook 支持：beforePushBreadcrumb 可以拦截和修改行为数据
 */
class Breadcrumb {
  constructor() {
    // 【面试重点】用户行为存放的最大长度，防止内存溢出
    this.maxBreadcrumbs = 20;
    // 行为栈数组
    this.stack = [];
    // 添加行为前的 Hook 函数
    this.beforePushBreadcrumb = null;
  }

  /**
   * 配置行为栈选项
   * @param {Object} options - 配置项
   * @param {number} options.maxBreadcrumbs - 最大行为记录数
   * @param {Function} options.beforePushBreadcrumb - 添加行为前的 Hook
   */
  bindOptions(options = {}) {
    const { maxBreadcrumbs, beforePushBreadcrumb } = options;
    
    if (typeof maxBreadcrumbs === 'number' && maxBreadcrumbs > 0) {
      this.maxBreadcrumbs = maxBreadcrumbs;
    }
    
    if (typeof beforePushBreadcrumb === 'function') {
      this.beforePushBreadcrumb = beforePushBreadcrumb;
    }
  }

  /**
   * 添加用户行为到栈中
   * 
   * 【面试重点】添加流程：
   * 1. 执行 beforePushBreadcrumb Hook，支持过滤和修改
   * 2. 检查容量，超出则移除最早的记录（FIFO）
   * 3. 添加时间戳
   * 4. 按时间排序
   * 
   * @param {Object} data - 行为数据
   * @param {string} data.type - 行为类型
   * @param {string} data.category - 行为分类
   * @param {*} data.data - 行为详情
   * @param {string} data.message - 行为描述
   */
  push(data) {
    // 【面试重点】Hook 机制：允许用户自定义过滤逻辑
    // 例如：过滤敏感信息、忽略某些不重要的行为
    if (typeof this.beforePushBreadcrumb === 'function') {
      const result = this.beforePushBreadcrumb(data);
      // 返回 falsy 值则不添加
      if (!result) return;
      // 支持修改数据
      this.immediatePush(result);
      return;
    }
    this.immediatePush(data);
  }

  /**
   * 直接添加行为到栈中（跳过 Hook）
   * @param {Object} data - 行为数据
   */
  immediatePush(data) {
    // 添加时间戳
    if (!data.time) {
      data.time = getTimestamp();
    }
    
    // 【面试重点】FIFO 策略：容量满时移除最早的记录
    if (this.stack.length >= this.maxBreadcrumbs) {
      this.shift();
    }
    
    this.stack.push(data);
    
    // 【面试重点】按时间排序，确保行为顺序正确
    // 因为异步操作可能导致添加顺序与实际发生顺序不一致
    this.stack.sort((a, b) => a.time - b.time);
  }

  /**
   * 移除最早的行为记录
   * @returns {boolean} 是否成功移除
   */
  shift() {
    return this.stack.shift() !== undefined;
  }

  /**
   * 清空行为栈
   */
  clear() {
    this.stack = [];
  }

  /**
   * 获取当前行为栈
   * 【面试重点】在错误上报时，附带用户行为栈，帮助复现问题
   * @returns {Array} 行为栈数组
   */
  getStack() {
    // 返回副本，防止外部修改
    return [...this.stack];
  }

  /**
   * 获取行为栈的长度
   * @returns {number} 行为栈长度
   */
  getStackLength() {
    return this.stack.length;
  }

  /**
   * 根据事件类型获取行为分类
   * 
   * 【面试重点】行为分类的作用：
   * 1. 便于后端分析和聚合
   * 2. 便于前端过滤和筛选
   * 3. 便于问题定位
   * 
   * @param {string} type - 事件类型
   * @returns {string} 行为分类
   */
  getCategory(type) {
    return EVENT_TYPE_MAP[type] || BREADCRUMB_TYPES.CUSTOM;
  }

  /**
   * 创建一条行为记录
   * @param {string} type - 事件类型
   * @param {string} message - 行为描述
   * @param {*} data - 行为详情
   * @returns {Object} 行为记录
   */
  createBreadcrumb(type, message, data = null) {
    return {
      type,
      category: this.getCategory(type),
      message,
      data,
      time: getTimestamp(),
      // 页面信息
      pageUrl: window.location.href,
      pageTitle: document.title,
    };
  }
}

// 【面试重点】单例模式：全局只有一个行为栈实例
// 使用 window 对象存储，确保不同模块引用同一实例
const _support = window.__burialPoint__ || (window.__burialPoint__ = {});
export const breadcrumb = _support.breadcrumb || (_support.breadcrumb = new Breadcrumb());

/**
 * 初始化行为栈配置
 * @param {Object} options - 配置项
 */
export function initBreadcrumb(options) {
  breadcrumb.bindOptions(options);
}

export default breadcrumb;
