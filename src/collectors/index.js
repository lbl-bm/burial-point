// 数据收集器
import { UAParser } from "ua-parser-js";
import { v4 as uuidv4 } from "uuid";

// 设备信息收集器
export class DeviceCollector {
  static collect() {
    const parser = new UAParser();
    const result = parser.getResult();

    return {
      browser: result.browser,
      os: result.os,
      device: result.device,
      userAgent: result.ua, // 完整的用户代理字符串
      screenResolution: {
        width: window.screen.width,
        height: window.screen.height,
      },
      deviceId: this.getOrCreateDeviceId(),
    };
  }

  // 获取或创建用户设备唯一ID
  static getOrCreateDeviceId() {
    let deviceId = localStorage.getItem("burial_device_id");
    if (!deviceId) {
      deviceId = uuidv4();
      localStorage.setItem("burial_device_id", deviceId);
    }
    return deviceId;
  }
}

// IP和网络信息收集器
export class NetworkCollector {
  static async collect() {
    const connection =
      navigator.connection ||
      navigator.mozConnection ||
      navigator.webkitConnection;
    const networkInfo = {
      online: navigator.onLine,
      effectiveType: connection ? connection.effectiveType : null,
      downlink: connection ? connection.downlink : null,
      rtt: connection ? connection.rtt : null,
    };

    try {
      const response = await fetch("https://api.ipify.org?format=json"); // 获取用户的IP地址
      const data = await response.json();
      networkInfo.ip = data.ip;
    } catch (error) {
      console.error("Failed to fetch IP:", error);
      networkInfo.ip = null;
    }

    return networkInfo;
  }
}

// 地理位置收集器
export class GeoCollector {
  static async collect() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        resolve({ error: "Geolocation not supported" });
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
          });
        },
        (error) => {
          resolve({ error: error.message });
        },
        {
          enableHighAccuracy: true,
          timeout: 5000,
          maximumAge: 0,
        }
      );
    });
  }
}

// 用户登录信息收集器
export class LoginCollector {
  static collect(params) {
    const {
      status, // 登录状态
      method, // 登录方式
      errorMessage, // 登录失败时的错误信息
      userId, // 登录成功时的用户id
      duration, // 登录过程耗时
    } = params;

    return {
      timestamp: new Date().toISOString(),
      status,
      method,
      errorMessage: status === "failure" ? errorMessage : null,
      userId: status === "success" ? userId : null,
      duration,
      userAgent: navigator.userAgent,
      platform: {
        // 用户使用的登录平台信息
        isMobile: /Mobile|Android|iOS|iPhone|iPad/i.test(navigator.userAgent),
        isApp: /AppName/i.test(navigator.userAgent),
      },
    };
  }
}

// 用户行为收集器
/**
 * 【面试重点】用户行为收集器
 * 
 * 收集用户的交互行为，如点击、输入、滚动等
 * 收集的数据会被添加到用户行为栈（Breadcrumb）中
 */
export class BehaviorCollector {
  static collect(event) {
    // 获取事件目标元素
    const target = event.target;
    
    // 收集元素信息
    const elementInfo = {
      tagName: target.tagName || '',
      className: target.className || '',
      id: target.id || '',
      // 【面试重点】收集元素的文本内容（限制长度）
      innerText: target.innerText ? target.innerText.slice(0, 100) : '',
      // 收集 data-* 属性，用于业务分析
      dataset: target.dataset ? { ...target.dataset } : {},
    };

    // 【面试重点】生成元素的选择器路径，便于定位
    const path = BehaviorCollector.getElementPath(target);

    return {
      timestamp: new Date().toISOString(),
      type: event.type,
      target: elementInfo,
      // 元素选择器路径
      path,
      // 页面信息
      page: {
        url: window.location.href,
        title: document.title,
        referrer: document.referrer,
      },
      // 点击位置（如果是点击事件）
      position: event.type === 'click' ? {
        x: event.clientX,
        y: event.clientY,
        pageX: event.pageX,
        pageY: event.pageY,
      } : null,
    };
  }

  /**
   * 【面试重点】获取元素的 DOM 路径
   * 
   * 生成一个可以唯一标识元素的选择器路径
   * 例如: "html > body > div#app > div.container > button.submit-btn"
   * 
   * @param {HTMLElement} element - DOM 元素
   * @param {number} maxDepth - 最大深度
   * @returns {string} 元素路径
   */
  static getElementPath(element, maxDepth = 5) {
    const path = [];
    let currentElement = element;
    let depth = 0;

    while (currentElement && currentElement !== document.body && depth < maxDepth) {
      let selector = currentElement.tagName.toLowerCase();
      
      // 添加 ID
      if (currentElement.id) {
        selector += `#${currentElement.id}`;
      }
      // 添加类名（最多 2 个）
      else if (currentElement.className && typeof currentElement.className === 'string') {
        const classes = currentElement.className.split(' ').filter(c => c).slice(0, 2);
        if (classes.length > 0) {
          selector += `.${classes.join('.')}`;
        }
      }

      path.unshift(selector);
      currentElement = currentElement.parentElement;
      depth++;
    }

    return path.join(' > ');
  }
}

/**
 * 页面停留时间收集器
 * 
 * 【面试重点】用户活跃时长统计的设计思想：
 * 
 * 1. 为什么要区分"总停留时长"和"活跃时长"？
 *    - 总停留时长：页面打开到关闭的时间，可能包含挂机、切换标签页等无效时间
 *    - 活跃时长：用户真正与页面交互/关注的时间，更准确反映用户参与度
 *    - 活跃率（活跃时长/总停留时长）：判断内容是否吸引用户
 * 
 * 2. 如何判断用户是否"活跃"？
 *    - 交互型活跃：鼠标移动、点击、滚动、键盘输入
 *    - 关注型活跃：页面可见且在前台（即使没有交互，用户可能在阅读）
 *    - 心跳检测：定期检查用户状态，避免遗漏
 * 
 * 3. 性能优化
 *    - 高频事件（mousemove、scroll）使用节流
 *    - 使用 requestIdleCallback 在空闲时计算
 *    - 正确清理事件监听器，避免内存泄漏
 * 
 * 4. 准确性保证
 *    - 心跳机制：每隔固定时间检查一次状态
 *    - 页面可见性：使用 visibilitychange 精确判断
 *    - 多维度判断：结合交互和关注两个维度
 */
export class PageDurationCollector {
  // 【面试重点】使用实例属性而不是静态属性，支持多实例场景
  static instance = null;
  
  constructor() {
    // 时间记录
    this.startTime = 0;
    this.lastActiveTime = 0;
    this.lastHeartbeatTime = 0;
    
    // 时长统计
    this.totalDuration = 0;
    this.activeDuration = 0;      // 交互型活跃时长
    this.engagementDuration = 0;  // 关注型活跃时长（页面可见）
    
    // 状态标记
    this.isPageVisible = true;    // 页面是否可见
    this.isWindowFocused = true;  // 窗口是否聚焦
    this.hasRecentInteraction = false; // 最近是否有交互
    
    // 【面试重点】配置项，可以根据业务场景调整
    this.config = {
      heartbeatInterval: 5000,     // 心跳间隔（毫秒）
      interactionTimeout: 10000,   // 交互超时时间（毫秒），超过这个时间没有交互则认为用户可能离开
      throttleWait: 1000,          // 节流等待时间（毫秒）
    };
    
    // 定时器
    this.heartbeatTimer = null;
    
    // 【面试重点】保存绑定后的函数引用，用于正确移除事件监听器
    this.bindedHandlers = {
      handleInteraction: null,
      handleVisibilityChange: null,
      handleWindowBlur: null,
      handleWindowFocus: null,
      handleBeforeUnload: null,
    };
  }

  /**
   * 【面试重点】单例模式
   * 确保全局只有一个收集器实例
   */
  static getInstance() {
    if (!PageDurationCollector.instance) {
      PageDurationCollector.instance = new PageDurationCollector();
    }
    return PageDurationCollector.instance;
  }

  /**
   * 静态方法，兼容原有调用方式
   */
  static start() {
    return PageDurationCollector.getInstance().startTracking();
  }

  static collect() {
    return PageDurationCollector.getInstance().collectData();
  }

  static stop() {
    return PageDurationCollector.getInstance().stopTracking();
  }

  /**
   * 开始追踪
   */
  startTracking() {
    // 使用 performance.now() 获取高精度时间戳
    this.startTime = performance.now();
    this.lastActiveTime = this.startTime;
    this.lastHeartbeatTime = this.startTime;
    
    // 重置统计数据
    this.totalDuration = 0;
    this.activeDuration = 0;
    this.engagementDuration = 0;
    
    // 初始化状态
    this.isPageVisible = !document.hidden;
    this.isWindowFocused = document.hasFocus();
    this.hasRecentInteraction = false;
    
    // 绑定事件
    this.bindEvents();
    
    // 【面试重点】启动心跳检测
    this.startHeartbeat();
    
    return this;
  }

  /**
   * 【面试重点】节流函数
   * 
   * 为什么需要节流？
   * - mousemove 每秒可能触发 60+ 次
   * - scroll 每秒可能触发 100+ 次
   * - 不节流会导致大量无意义的函数调用
   */
  throttle(func, wait) {
    let lastTime = 0;
    let timer = null;
    
    return (...args) => {
      const now = performance.now();
      const remaining = wait - (now - lastTime);
      
      if (remaining <= 0) {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        lastTime = now;
        func.apply(this, args);
      } else if (!timer) {
        // 【面试重点】trailing 调用，确保最后一次事件也能被处理
        timer = setTimeout(() => {
          lastTime = performance.now();
          timer = null;
          func.apply(this, args);
        }, remaining);
      }
    };
  }

  /**
   * 绑定事件监听器
   */
  bindEvents() {
    // 【面试重点】创建节流后的交互处理函数
    this.bindedHandlers.handleInteraction = this.throttle(
      this.handleInteraction.bind(this),
      this.config.throttleWait
    );
    
    // 其他处理函数
    this.bindedHandlers.handleVisibilityChange = this.handleVisibilityChange.bind(this);
    this.bindedHandlers.handleWindowBlur = this.handleWindowBlur.bind(this);
    this.bindedHandlers.handleWindowFocus = this.handleWindowFocus.bind(this);
    this.bindedHandlers.handleBeforeUnload = this.handleBeforeUnload.bind(this);
    
    // 监听用户交互事件（使用 passive: true 提升滚动性能）
    const interactionEvents = ['mousemove', 'keydown', 'scroll', 'click', 'touchstart', 'touchmove'];
    interactionEvents.forEach(event => {
      document.addEventListener(event, this.bindedHandlers.handleInteraction, { passive: true });
    });
    
    // 监听页面可见性变化
    document.addEventListener('visibilitychange', this.bindedHandlers.handleVisibilityChange);
    
    // 监听窗口焦点变化
    window.addEventListener('blur', this.bindedHandlers.handleWindowBlur);
    window.addEventListener('focus', this.bindedHandlers.handleWindowFocus);
    
    // 【面试重点】监听页面卸载，确保数据能被收集
    window.addEventListener('beforeunload', this.bindedHandlers.handleBeforeUnload);
  }

  /**
   * 【面试重点】处理用户交互
   * 
   * 交互发生时：
   * 1. 更新最后交互时间
   * 2. 标记有最近交互
   * 3. 累加活跃时长
   */
  handleInteraction() {
    const now = performance.now();
    
    // 只有页面可见时才计算活跃时长
    if (this.isPageVisible && this.isWindowFocused) {
      const timeSinceLastActive = now - this.lastActiveTime;
      
      // 【面试重点】如果距离上次活跃时间在合理范围内，累加活跃时长
      // 这里使用 interactionTimeout 而不是硬编码的 5000ms
      if (timeSinceLastActive < this.config.interactionTimeout) {
        this.activeDuration += timeSinceLastActive;
      }
      // 如果超时了，说明用户可能中间离开了，只计算当前这次交互的时间点
    }
    
    this.lastActiveTime = now;
    this.hasRecentInteraction = true;
  }

  /**
   * 【面试重点】心跳检测机制
   * 
   * 为什么需要心跳？
   * 1. 用户可能在阅读内容，没有交互但在关注页面
   * 2. 定期检查可以捕捉到这种"无交互但在关注"的状态
   * 3. 避免因为事件漏掉而导致统计不准确
   */
  startHeartbeat() {
    this.heartbeatTimer = setInterval(() => {
      this.heartbeat();
    }, this.config.heartbeatInterval);
  }

  heartbeat() {
    const now = performance.now();
    
    // 【面试重点】关注型活跃：页面可见且窗口聚焦
    // 即使没有交互，用户也可能在阅读内容
    if (this.isPageVisible && this.isWindowFocused) {
      const timeSinceLastHeartbeat = now - this.lastHeartbeatTime;
      this.engagementDuration += timeSinceLastHeartbeat;
      
      // 如果有最近交互，额外记录交互型活跃
      // 但要避免重复计算（因为 handleInteraction 已经计算过了）
    }
    
    this.lastHeartbeatTime = now;
    this.hasRecentInteraction = false; // 重置交互标记
  }

  /**
   * 处理页面可见性变化
   */
  handleVisibilityChange() {
    const now = performance.now();
    
    if (document.hidden) {
      // 页面变为不可见
      this.isPageVisible = false;
      
      // 【面试重点】结算当前的活跃时长
      if (this.isWindowFocused) {
        const timeSinceLastActive = now - this.lastActiveTime;
        if (timeSinceLastActive < this.config.interactionTimeout) {
          this.activeDuration += timeSinceLastActive;
        }
      }
    } else {
      // 页面变为可见
      this.isPageVisible = true;
      this.lastActiveTime = now;
      this.lastHeartbeatTime = now;
    }
  }

  /**
   * 处理窗口失焦
   */
  handleWindowBlur() {
    const now = performance.now();
    
    if (this.isWindowFocused) {
      this.isWindowFocused = false;
      
      // 结算当前的活跃时长
      const timeSinceLastActive = now - this.lastActiveTime;
      if (timeSinceLastActive < this.config.interactionTimeout) {
        this.activeDuration += timeSinceLastActive;
      }
    }
  }

  /**
   * 处理窗口聚焦
   */
  handleWindowFocus() {
    this.isWindowFocused = true;
    this.lastActiveTime = performance.now();
    this.lastHeartbeatTime = performance.now();
  }

  /**
   * 处理页面卸载
   */
  handleBeforeUnload() {
    // 确保最后的数据被计算
    this.collectData();
  }

  /**
   * 收集数据
   */
  collectData() {
    const now = performance.now();
    
    // 更新总停留时长
    this.totalDuration = now - this.startTime;
    
    // 【面试重点】如果当前页面可见且窗口聚焦，结算最后一段活跃时长
    if (this.isPageVisible && this.isWindowFocused) {
      const timeSinceLastActive = now - this.lastActiveTime;
      if (timeSinceLastActive < this.config.interactionTimeout) {
        // 创建一个临时的活跃时长，不修改实际值（因为 collect 可能被多次调用）
        const finalActiveDuration = this.activeDuration + timeSinceLastActive;
        const finalEngagementDuration = this.engagementDuration + (now - this.lastHeartbeatTime);
        
        return this.formatResult(now, finalActiveDuration, finalEngagementDuration);
      }
    }
    
    return this.formatResult(now, this.activeDuration, this.engagementDuration);
  }

  /**
   * 格式化结果
   */
  formatResult(now, activeDuration, engagementDuration) {
    const totalDuration = now - this.startTime;
    
    // 【面试重点】计算各种维度的数据
    return {
      // 原始数据（毫秒）
      totalDuration: Math.round(totalDuration),
      activeDuration: Math.round(activeDuration),           // 交互型活跃时长
      engagementDuration: Math.round(engagementDuration),   // 关注型活跃时长
      
      // 秒级数据（便于阅读）
      totalDurationSeconds: Math.round(totalDuration / 1000),
      activeDurationSeconds: Math.round(activeDuration / 1000),
      engagementDurationSeconds: Math.round(engagementDuration / 1000),
      
      // 【面试重点】活跃率计算
      activeRate: totalDuration > 0 
        ? Math.round((activeDuration / totalDuration) * 100) / 100 
        : 0,
      engagementRate: totalDuration > 0 
        ? Math.round((engagementDuration / totalDuration) * 100) / 100 
        : 0,
      
      // 时间戳
      startTime: this.startTime,
      endTime: now,
      
      // 配置信息（便于分析）
      config: { ...this.config },
    };
  }

  /**
   * 停止追踪
   */
  stopTracking() {
    const result = this.collectData();
    this.unbindEvents();
    this.stopHeartbeat();
    return result;
  }

  /**
   * 【面试重点】正确移除事件监听器
   * 
   * 为什么原来的方案无法正确移除？
   * 因为 addEventListener 时使用的是 () => this.updateLastActiveTime()
   * 而 removeEventListener 时使用的是 this.updateLastActiveTime
   * 这两个不是同一个函数引用
   */
  unbindEvents() {
    const interactionEvents = ['mousemove', 'keydown', 'scroll', 'click', 'touchstart', 'touchmove'];
    interactionEvents.forEach(event => {
      document.removeEventListener(event, this.bindedHandlers.handleInteraction);
    });
    
    document.removeEventListener('visibilitychange', this.bindedHandlers.handleVisibilityChange);
    window.removeEventListener('blur', this.bindedHandlers.handleWindowBlur);
    window.removeEventListener('focus', this.bindedHandlers.handleWindowFocus);
    window.removeEventListener('beforeunload', this.bindedHandlers.handleBeforeUnload);
  }

  stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  /**
   * 【面试重点】配置更新方法
   * 允许根据不同业务场景调整参数
   */
  setConfig(config) {
    this.config = { ...this.config, ...config };
    return this;
  }
}

/**
 * Q1: 你是怎么定义"活跃"的？
 * > A: 我们区分了两种活跃：
 * - 交互型活跃：用户有明确的交互行为（点击、滚动、输入）
 * - 关注型活跃：页面可见且在前台，用户可能在阅读但没有交互
 *
 * > 通过心跳机制，每 5 秒检测一次状态，可以捕捉到"阅读但无交互"的场景。
 *
 * Q2: 高频事件怎么处理的？
 * > A: 使用节流（throttle），将 mousemove、scroll 等事件从每秒 60+ 次降低到每秒 1 次。同时使用 { passive: true } 提升滚动性能。
 *
 * Q3: 怎么保证数据准确性？
 * > A: 
 *> 1. 心跳机制定期检测，避免遗漏
 *> 2. 监听 visibilitychange 精确判断页面可见性
 *> 3. 监听 blur/focus 判断窗口焦点
 *> 4. beforeunload 确保页面关闭时数据被收集
 *
 * Q4: 有没有遇到什么坑？
 * > A: 最大的坑是事件监听器无法正确移除。原来使用箭头函数 () => this.method()，但 removeEventListener 时传的是 this.method，这两个不是同一个引用。解决方案是保存绑定后的函数引用。
 *
 * Q5: 这个数据有什么业务价值？
 * > A:
 * > - 活跃率可以判断内容是否吸引用户
 * > - 对比不同页面的活跃时长，优化用户体验
 * > - 结合转化率分析，找出流失环节
 *
 * 面试加分点
 * 你还可以主动提出一些延伸思考：
 * 如何检测"假活跃"（用户开着页面但去做其他事了）
 * SPA 应用中路由切换时如何处理（需要重置计时）
 * 如何与后端配合做用户画像分析
 */

// 数据属性标记收集器（半自动埋点）
export class AttributeTrackCollector {
  static collect(event) {
    // 检查事件目标或其父元素是否有 data-track 属性
    const trackElement = this.findTrackElement(event.target);

    if (!trackElement || !trackElement.dataset.track) {
      return null;
    }

    // 获取埋点标记值
    const trackValue = trackElement.dataset.track;

    // 获取额外的数据属性 (data-track-*)
    const extraData = this.getExtraTrackData(trackElement);

    return {
      type: "attribute_track",
      event_type: event.type,
      track_value: trackValue,
      timestamp: new Date().toISOString(),
      page: {
        url: window.location.href,
        title: document.title,
      },
      target: {
        tagName: trackElement.tagName,
        className: trackElement.className,
        id: trackElement.id,
      },
      extra_data: extraData,
    };
  }

  // 向上查找带有 data-track 属性的最近元素
  static findTrackElement(element, maxDepth = 5) {
    let currentElement = element;
    let depth = 0;

    while (currentElement && depth < maxDepth) {
      if (currentElement.dataset && currentElement.dataset.track) {
        return currentElement;
      }
      currentElement = currentElement.parentElement;
      depth++;
    }

    return null;
  }

  // 获取元素上的所有 data-track-* 属性
  static getExtraTrackData(element) {
    const extraData = {};

    if (!element.dataset) return extraData;

    Object.keys(element.dataset).forEach((key) => {
      if (key !== "track" && key.startsWith("track")) {
        // 将驼峰式的 trackXxx 转换为下划线形式 track_xxx
        const normalizedKey = key
          .replace("track", "")
          .replace(/([A-Z])/g, "_$1")
          .toLowerCase()
          .replace(/^_/, "");

        extraData[normalizedKey] = element.dataset[key];
      }
    });

    return extraData;
  }
}
