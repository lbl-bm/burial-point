// 工具函数

/**
 * 获取当前页面URL
 * @returns {string} 当前页面URL
 */
export function getLocationHref() {
  return window.location.href;
}

/**
 * 获取当前时间戳
 * @returns {number} 当前时间戳
 */
export function getTimestamp() {
  return Date.now();
}

/**
 * 【面试重点】生成 UUID
 * 
 * 生成方式：
 * 1. 优先使用 crypto.randomUUID()（现代浏览器原生支持）
 * 2. 降级使用自定义实现
 * 
 * @returns {string} UUID 字符串
 */
export function generateUUID() {
  // 现代浏览器原生支持
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  
  // 降级方案：手动生成 UUID v4
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

/**
 * 判断值是否为空
 * @param {any} value - 要判断的值
 * @returns {boolean} 是否为空
 */
export function isEmpty(value) {
  return value === null || value === undefined || value === '';
}

/**
 * 验证配置项
 * @param {any} value - 配置值
 * @param {string} name - 配置名称
 * @param {string} type - 期望类型
 * @returns {boolean} 是否有效
 */
export function validateOption(value, name, type) {
  if (value === undefined || value === null) return false;
  
  if (typeof value !== type) {
    console.warn(`[BurialPoint] ${name} 期望 ${type} 类型，但是传入 ${typeof value}`);
    return false;
  }
  
  return true;
}

/**
 * 添加事件监听
 * @param {Element|Window} target - 目标元素
 * @param {string} eventName - 事件名称
 * @param {Function} handler - 事件处理函数
 * @param {boolean|Object} options - 事件选项
 * @returns {Function} 移除事件监听的函数
 */
export function on(target, eventName, handler, options = false) {
  if (!target || !eventName || typeof handler !== "function") return () => {};

  target.addEventListener(eventName, handler, options);

  return () => {
    target.removeEventListener(eventName, handler, options);
  };
}

/**
 * 解析URL参数
 * @param {string} url - URL
 * @returns {Object} 参数对象
 */
export function parseGetParams(url) {
  if (!url || typeof url !== "string") return {};

  try {
    const urlObj = new URL(url);
    const params = {};

    for (const [key, value] of urlObj.searchParams.entries()) {
      params[key] = value;
    }

    return params;
  } catch (error) {
    console.error("Failed to parse URL:", error);
    return {};
  }
}

/**
 * 检查对象是否超过大小限制
 * @param {Object} obj - 要检查的对象
 * @param {number} limit - 大小限制（字节）
 * @returns {boolean} 是否超过限制
 */
export function isObjectOverSizeLimit(obj, limit = 1024 * 100) {
  try {
    const size = new Blob([JSON.stringify(obj)]).size;
    return size > limit;
  } catch (error) {
    console.error("Failed to check object size:", error);
    return false;
  }
}

/**
 * 节流函数
 * @param {Function} func - 要节流的函数
 * @param {number} wait - 等待时间
 * @returns {Function} 节流后的函数
 */
export function throttle(func, wait) {
  let lastTime = 0;
  return function (...args) {
    const now = Date.now();
    if (now - lastTime >= wait) {
      func.apply(this, args);
      lastTime = now;
    }
  };
}

/**
 * 防抖函数
 * @param {Function} func - 要防抖的函数
 * @param {number} wait - 等待时间
 * @returns {Function} 防抖后的函数
 */
export function debounce(func, wait) {
  let timeout;
  return function (...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      func.apply(this, args);
    }, wait);
  };
}

/**
 * 执行函数列表
 * @param {Function|Array<Function>} functions - 要执行的函数或函数列表
 * @param {boolean} isAsync - 是否异步执行
 * @param {any} params - 函数参数
 * @returns {any} 函数执行结果
 */
export function executeFunctions(functions, isAsync, params) {
  if (!functions) return params;

  const functionList = Array.isArray(functions) ? functions : [functions];

  if (isAsync) {
    functionList.forEach((func) => {
      if (typeof func === "function") {
        try {
          func(params);
        } catch (error) {
          console.error("Failed to execute async function:", error);
        }
      }
    });
    return params;
  } else {
    let result = params;

    for (const func of functionList) {
      if (typeof func === "function") {
        try {
          const funcResult = func(result);
          if (funcResult === false) return false;
          if (funcResult !== undefined) result = funcResult;
        } catch (error) {
          console.error("Failed to execute function:", error);
        }
      }
    }

    return result;
  }
}
