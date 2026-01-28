/**
 * 数据发送模块
 * 负责处理数据的批量发送、重试机制和错误处理
 * 
 * 【面试重点】数据上报的设计考量：
 * 
 * 1. 上报方式优先级：
 *    - sendBeacon > 图片打点 > Fetch
 *    - sendBeacon 的优势：不阻塞页面卸载，可靠性高
 * 
 * 2. 批量上报：
 *    - 减少 HTTP 请求次数
 *    - 提高网络效率
 * 
 * 3. 异步处理：
 *    - 使用 requestIdleCallback 在浏览器空闲时处理
 *    - 避免影响页面性能
 * 
 * 4. 重试机制：
 *    - 指数退避算法
 *    - 防止服务器过载
 */
import { isObjectOverSizeLimit, generateUUID, getTimestamp } from "../utils/helpers";
import { eventBus } from "./eventBus";
import { breadcrumb } from "./breadcrumb";

/**
 * 【面试重点】异步任务队列
 * 
 * 设计思想：
 * 1. 使用 requestIdleCallback 在浏览器空闲时执行任务
 * 2. 不支持 requestIdleCallback 时，降级为 Promise.resolve()
 * 3. 避免阻塞主线程，提高页面性能
 */
class Queue {
  constructor() {
    this.stack = [];
    this.isFlushing = false;
  }

  /**
   * 添加任务到队列
   * @param {Function} fn - 任务函数
   */
  addFn(fn) {
    if (typeof fn !== 'function') return;
    
    this.stack.push(fn);
    
    if (!this.isFlushing) {
      this.isFlushing = true;
      this.flushStack();
    }
  }

  /**
   * 执行队列中的任务
   * 
   * 【面试重点】requestIdleCallback 的使用：
   * - 在浏览器空闲时执行回调
   * - deadline.timeRemaining() 返回剩余空闲时间
   * - 避免影响关键渲染路径
   */
  flushStack() {
    const flush = () => {
      const fn = this.stack.shift();
      if (fn) {
        fn();
        this.flushStack();
      } else {
        this.isFlushing = false;
      }
    };

    // 【面试重点】优先使用 requestIdleCallback
    // 这样可以在浏览器空闲时执行上报任务，不影响页面性能
    if ('requestIdleCallback' in window) {
      requestIdleCallback((deadline) => {
        // 有剩余空闲时间才执行
        if (deadline.timeRemaining() > 0) {
          flush();
        } else {
          // 没有空闲时间，延迟到下一帧
          this.flushStack();
        }
      });
    } else {
      // 降级方案：使用 Promise.resolve() 异步执行
      Promise.resolve().then(flush);
    }
  }

  /**
   * 清空队列
   */
  clear() {
    this.stack = [];
    this.isFlushing = false;
  }
}

class SendData {
  constructor() {
    this.dataQueue = [];        // 数据队列
    this.taskQueue = new Queue(); // 任务队列
    this.timer = null;
    this.options = {};
    // 【面试重点】每次页面加载的唯一标识，用于关联同一次会话的数据
    this.uuid = generateUUID();
    // 用户标识
    this.userId = '';
    // API Key
    this.apikey = '';
  }

  /**
   * 初始化配置
   * 
   * 【面试重点】配置项说明：
   * - useBeacon: 是否优先使用 sendBeacon
   * - useImgUpload: sendBeacon 失败时是否使用图片打点
   * - beforeDataReport: 数据上报前的 Hook，可以用于数据加工
   * - getUserId: 自定义获取用户ID的方法
   * 
   * @param {Object} options - 配置项
   */
  init(options = {}) {
    this.options = {
      url: "/burial/report",      // 上报地址
      method: "POST",             // 上报方法
      batchSize: 10,              // 批量上报数量
      batchWait: 1000,            // 批量等待时间（毫秒）
      retryTimes: 3,              // 重试次数
      retryDelay: 1000,           // 重试基础延迟（毫秒）
      maxQueueSize: 100,          // 队列最大长度
      overflowHandle: "abandon",  // 队列溢出处理：'abandon'|'flush'
      useBeacon: true,            // 【新增】是否优先使用 sendBeacon
      useImgUpload: true,         // 【新增】是否使用图片打点降级
      ...options,
    };

    // 设置用户信息
    if (options.userId) {
      this.userId = options.userId;
    }
    if (options.apikey) {
      this.apikey = options.apikey;
    }
    if (typeof options.getUserId === 'function') {
      this.getUserId = options.getUserId;
    }

    // 监听数据事件
    this.initEventListeners();
    
    // 【面试重点】监听页面卸载，确保数据发送
    this.bindPageUnload();
  }

  /**
   * 监听页面卸载事件
   * 
   * 【面试重点】页面卸载时的数据上报：
   * 1. beforeunload 事件：同步执行，可能会被浏览器取消
   * 2. visibilitychange 事件：hidden 时触发，更可靠
   * 3. sendBeacon：专门为页面卸载设计，保证数据发送
   */
  bindPageUnload() {
    // 【面试重点】visibilitychange 比 beforeunload 更可靠
    // 因为移动端浏览器可能不触发 beforeunload
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.flush(true); // 强制使用 beacon
      }
    });

    // 兼容桌面端
    window.addEventListener('beforeunload', () => {
      this.flush(true);
    });
  }

  /**
   * 初始化事件监听
   */
  initEventListeners() {
    // 监听错误数据
    eventBus.on("error", (data) => this.add(data));

    // 监听性能数据
    eventBus.on("performance", (data) => this.add(data));

    // 监听行为数据
    eventBus.on("behavior", (data) => this.add(data));

    // 监听PV数据
    eventBus.on("pv", (data) => this.add(data));

    // 监听HTTP请求数据
    eventBus.on("http", (data) => this.add(data));

    // 监听刷新请求
    eventBus.on("flush", () => this.flush());

    // 监听销毁请求
    eventBus.on("destroy", () => this.destroy());
  }

  /**
   * 获取用户ID
   * @returns {string} 用户ID
   */
  getAuthId() {
    if (typeof this.getUserId === 'function') {
      const id = this.getUserId();
      if (typeof id === 'string' || typeof id === 'number') {
        return id;
      }
    }
    return this.userId || '';
  }

  /**
   * 获取公共数据
   * 
   * 【面试重点】数据增强：
   * - 添加用户信息
   * - 添加页面信息
   * - 添加会话标识
   * - 附带用户行为栈（breadcrumb）
   * 
   * @param {Object} data - 原始数据
   * @returns {Object} 增强后的数据
   */
  getTransportData(data) {
    const enrichedData = {
      ...data,
      // 用户信息
      userId: this.getAuthId(),
      apikey: this.apikey,
      // 会话信息
      uuid: this.uuid,
      // 页面信息
      pageUrl: window.location.href,
      timestamp: getTimestamp(),
    };

    // 【面试重点】附带用户行为栈
    // 性能数据不需要附带行为栈，减少数据量
    const excludeBreadcrumb = ['performance', 'web-vital', 'resource'];
    if (!excludeBreadcrumb.includes(data.type)) {
      enrichedData.breadcrumb = breadcrumb.getStack();
    }

    return enrichedData;
  }

  /**
   * 添加数据到队列
   * @param {Object} data - 待发送的数据
   */
  add(data) {
    if (!data) return;

    // 检查数据大小
    if (isObjectOverSizeLimit(data)) {
      console.warn("Data size exceeds limit:", data);
      if (typeof this.options.localizationOverFlow === "function") {
        this.options.localizationOverFlow(data);
      }
      return;
    }

    // 【面试重点】数据增强
    let enrichedData = this.getTransportData(data);

    // 数据预处理 Hook
    if (typeof this.options.beforeDataReport === "function") {
      enrichedData = this.options.beforeDataReport(enrichedData);
      // 返回 falsy 值则不上报
      if (!enrichedData) return;
    }

    this.dataQueue.push(enrichedData);

    // 检查队列大小
    if (this.dataQueue.length >= this.options.maxQueueSize) {
      if (this.options.overflowHandle === "flush") {
        this.flush();
      } else {
        this.dataQueue.shift(); // 丢弃最早的数据
      }
    }

    // 检查是否需要立即发送
    if (this.dataQueue.length >= this.options.batchSize) {
      this.flush();
    } else {
      this.scheduleFlush();
    }
  }

  /**
   * 安排延迟发送
   */
  scheduleFlush() {
    if (this.timer) return;

    this.timer = setTimeout(() => {
      this.flush();
    }, this.options.batchWait);
  }

  /**
   * 立即发送队列中的数据
   * @param {boolean} useBeacon - 是否强制使用 beacon
   */
  async flush(useBeacon = false) {
    if (this.dataQueue.length === 0) return;

    clearTimeout(this.timer);
    this.timer = null;

    const data = this.dataQueue.splice(0);
    
    if (useBeacon || this.options.useBeacon) {
      // 优先使用 sendBeacon
      this.sendByBeacon(data);
    } else {
      await this.send(data);
    }
  }

  /**
   * 【面试重点】使用 sendBeacon 发送数据
   * 
   * sendBeacon 的优势：
   * 1. 不阻塞页面卸载
   * 2. 保证数据发送成功（即使页面已关闭）
   * 3. 异步执行，不影响用户体验
   * 4. 浏览器会保证在页面卸载前发送完成
   * 
   * @param {Array} data - 数据数组
   * @returns {boolean} 是否发送成功
   */
  sendByBeacon(data) {
    const url = this.options.url;
    const payload = JSON.stringify({
      data,
      timestamp: new Date().toISOString(),
    });

    // 【面试重点】sendBeacon 会返回 boolean 表示是否入队成功
    // 返回 true 不代表发送成功，只代表数据已加入发送队列
    const result = navigator.sendBeacon(url, payload);

    if (!result) {
      // sendBeacon 失败，降级处理
      console.warn('sendBeacon failed, falling back...');
      
      if (this.options.useImgUpload) {
        // 【面试重点】降级到图片打点
        this.sendByImg(data);
      } else {
        // 降级到 fetch
        this.sendByFetch(data);
      }
    }

    return result;
  }

  /**
   * 【面试重点】使用图片打点发送数据
   * 
   * 图片打点的优势：
   * 1. 跨域无限制
   * 2. 不需要等待响应
   * 3. 兼容性好
   * 
   * 图片打点的劣势：
   * 1. 只能发送 GET 请求
   * 2. 数据量受 URL 长度限制
   * 3. 无法获知发送结果
   * 
   * @param {Array} data - 数据数组
   */
  sendByImg(data) {
    // 【面试重点】使用任务队列异步执行，避免阻塞主线程
    this.taskQueue.addFn(() => {
      const img = new Image();
      const url = this.options.url;
      const spliceStr = url.indexOf('?') === -1 ? '?' : '&';
      
      // 压缩数据，减少 URL 长度
      const payload = encodeURIComponent(JSON.stringify({
        data,
        timestamp: new Date().toISOString(),
      }));
      
      img.src = `${url}${spliceStr}data=${payload}`;
    });
  }

  /**
   * 使用 Fetch 发送数据
   * @param {Array} data - 数据数组
   */
  sendByFetch(data) {
    this.taskQueue.addFn(() => {
      fetch(this.options.url, {
        method: 'POST',
        body: JSON.stringify({
          data,
          timestamp: new Date().toISOString(),
        }),
        headers: {
          'Content-Type': 'application/json',
        },
      }).catch(err => {
        console.error('Fetch send failed:', err);
      });
    });
  }

  /**
   * 发送数据（带重试机制）
   * 
   * 【面试重点】指数退避算法：
   * - 第1次重试：延迟 1s
   * - 第2次重试：延迟 2s
   * - 第3次重试：延迟 4s
   * - 防止服务器过载
   * 
   * @param {Array} data - 待发送的数据数组
   * @param {number} retryCount - 当前重试次数
   */
  async send(data, retryCount = 0) {
    try {
      const response = await fetch(this.options.url, {
        method: this.options.method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          data,
          timestamp: new Date().toISOString(),
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      if (typeof this.options.afterDataReport === "function") {
        this.options.afterDataReport(data, true);
      }
    } catch (error) {
      console.error("Failed to send data:", error);

      // 【面试重点】指数退避重试
      if (retryCount < this.options.retryTimes) {
        const delay = this.options.retryDelay * Math.pow(2, retryCount);
        setTimeout(() => {
          this.send(data, retryCount + 1);
        }, delay);
      } else {
        // 重试失败，尝试图片打点
        if (this.options.useImgUpload) {
          this.sendByImg(data);
        }
        
        if (typeof this.options.afterDataReport === "function") {
          this.options.afterDataReport(data, false, error);
        }
      }
    }
  }

  /**
   * 判断请求是否为 SDK 的上报请求
   * 用于在拦截 HTTP 请求时过滤掉上报请求本身
   * 
   * @param {string} targetUrl - 目标 URL
   * @returns {boolean} 是否为 SDK 上报请求
   */
  isSdkTransportUrl(targetUrl) {
    return this.options.url && targetUrl.indexOf(this.options.url) !== -1;
  }

  /**
   * 销毁实例
   */
  destroy() {
    clearTimeout(this.timer);
    this.flush(true); // 使用 beacon 发送剩余数据
    this.dataQueue = [];
    this.taskQueue.clear();
    this.options = {};
  }
}

// 【面试重点】单例模式
const _support = window.__burialPoint__ || (window.__burialPoint__ = {});
export const sendData = _support.sendData || (_support.sendData = new SendData());

/**
 * 初始化数据发送服务
 * @param {Object} options - 配置项
 */
export function initSendData(options) {
  sendData.init(options);
}
