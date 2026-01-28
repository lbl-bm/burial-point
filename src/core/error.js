/**
 * 错误监控模块
 * 
 * 【面试重点】错误监控的设计考量：
 * 
 * 1. 错误类型分类：
 *    - JS 运行时错误（window.onerror）
 *    - Promise 未捕获错误（unhandledrejection）
 *    - 资源加载错误（error 事件，需要捕获阶段）
 *    - 控制台错误（console.error）
 * 
 * 2. 错误去重机制：
 *    - 相同错误在同一会话中只上报一次
 *    - 通过生成错误唯一 hash 实现
 *    - 使用 Map 存储已上报的错误
 * 
 * 3. 错误堆栈解析：
 *    - 支持 Chrome 和 Firefox 的堆栈格式
 *    - 提取文件名、行号、列号
 */

import { eventBus } from './eventBus';
import { breadcrumb, BREADCRUMB_TYPES } from './breadcrumb';
import { getLocationHref, getTimestamp } from "../utils/helpers";
import { EVENTTYPES, SENDID, SENDTYPES } from '../common/constants';

// 【面试重点】错误去重 Map
// 使用 Map 存储已上报的错误 hash，同一会话中相同错误只上报一次
const _support = window.__burialPoint__ || (window.__burialPoint__ = {});
const errorMap = _support.errorMap || (_support.errorMap = new Map());

/**
 * 【面试重点】生成错误唯一标识
 * 
 * 原理：
 * 1. 将错误类型、消息、文件名、行号、列号拼接成字符串
 * 2. 使用简单的 hash 算法生成唯一 ID
 * 
 * @param {string} input - 输入字符串
 * @returns {string} 错误唯一标识
 */
function generateErrorUid(input) {
  let hash = 0;
  if (input.length === 0) return hash.toString();
  
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // 转换为 32 位整数
  }
  
  return Math.abs(hash).toString(16);
}

/**
 * 【面试重点】检查错误是否已存在（去重）
 * 
 * @param {string} hash - 错误 hash
 * @returns {boolean} 是否已存在
 */
function hasErrorExist(hash) {
  return errorMap.has(hash);
}

/**
 * 记录错误 hash
 * @param {string} hash - 错误 hash
 */
function recordError(hash) {
  errorMap.set(hash, true);
}

/**
 * 解析错误堆栈
 * 
 * 【面试重点】堆栈格式差异：
 * - Chrome: "    at functionName (filename:line:column)"
 * - Firefox: "functionName@filename:line:column"
 * 
 * @param {Error} err - 错误对象
 * @returns {Object} 格式化后的错误信息
 */
function parseStack(err) {
  const { stack = "", message = "" } = err;
  const result = { eventId: SENDID.CODE, errMessage: message, errStack: stack };

  if (stack) {
    // 【面试重点】Chrome 堆栈正则
    const rChromeCallStack = /^\s*at\s*([^(]+)\s*\((.+?):(\d+):(\d+)\)$/;
    // 【面试重点】Firefox 堆栈正则
    const rMozlliaCallStack = /^\s*([^@]*)@(.+?):(\d+):(\d+)$/;
    
    // chrome中包含了message信息,将其去除,并去除后面的换行符
    const callStackStr = stack.replace(
      new RegExp(`^[\\w\\s:]*${message}\n`),
      ""
    );
    
    const callStackFrameList = callStackStr
      .split("\n")
      .filter((item) => item)
      .map((str) => {
        const chromeErrResult = str.match(rChromeCallStack);
        if (chromeErrResult) {
          return {
            functionName: chromeErrResult[1].trim(),
            triggerPageUrl: chromeErrResult[2],
            line: parseInt(chromeErrResult[3]), // 错误发生位置的行数
            col: parseInt(chromeErrResult[4]),  // 错误发生位置的列数
          };
        }

        const mozlliaErrResult = str.match(rMozlliaCallStack);
        if (mozlliaErrResult) {
          return {
            functionName: mozlliaErrResult[1].trim() || 'anonymous',
            triggerPageUrl: mozlliaErrResult[2],
            line: parseInt(mozlliaErrResult[3]),
            col: parseInt(mozlliaErrResult[4]),
          };
        }
        return {};
      });
      
    const item = callStackFrameList[0] || {};
    return { ...result, ...item };
  }
  return result;
}

/**
 * 解析错误信息
 * @param {any} e - 错误源信息
 * @returns {Object} 标准格式的错误信息
 */
export function parseError(e) {
  if (e instanceof Error) {
    // fileName: 引发此错误的文件的路径 (此属性为非标准，所以下面得区分)
    const { message, stack, lineNumber, fileName, columnNumber } = e;
    if (fileName) {
      return {
        errMessage: message,
        errStack: stack,
        eventId: SENDID.CODE,
        line: lineNumber, // 不稳定属性 - 在某些浏览器可能是undefined，被废弃了
        col: columnNumber, // 不稳定属性 - 非标准，有些浏览器可能不支持
        triggerPageUrl: fileName, // 不稳定属性 - 非标准，有些浏览器可能不支持
      };
    }
    return parseStack(e);
  }
  if (e.message) return parseStack(e);

  // reject 错误
  if (typeof e === "string") return { eventId: SENDID.REJECT, errMessage: e };

  // console.error 暴露的错误
  if (Array.isArray(e))
    return { eventId: SENDID.CONSOLEERROR, errMessage: e.join(";") };

  return {};
}

/**
 * 【面试重点】处理错误信息并发送（带去重）
 * 
 * 去重流程：
 * 1. 生成错误唯一标识（hash）
 * 2. 检查 Map 中是否已存在该 hash
 * 3. 不存在则上报，并记录 hash
 * 
 * @param {Object} errorObj - 错误对象
 * @param {string} errorType - 错误类型
 */
export function handleSendError(errorObj, errorType = 'error') {
  if (!errorObj || !errorObj.errMessage) return;

  // 【面试重点】生成错误唯一标识
  const { errMessage, triggerPageUrl = '', line = '', col = '' } = errorObj;
  const errorUid = generateErrorUid(
    `${errorType}-${errMessage}-${triggerPageUrl}-${line}-${col}`
  );

  // 【面试重点】错误去重检查
  if (hasErrorExist(errorUid)) {
    console.log('[BurialPoint] Duplicate error ignored:', errMessage);
    return;
  }

  // 记录错误
  recordError(errorUid);

  // 添加到用户行为栈
  breadcrumb.push({
    type: errorType,
    category: BREADCRUMB_TYPES.CODEERROR,
    message: errMessage,
    data: {
      ...errorObj,
      errorUid,
    },
    time: getTimestamp(),
  });

  // 发送错误数据
  eventBus.emit('error', {
    ...errorObj,
    type: 'error',
    subType: errorType,
    errorUid,
    eventType: SENDTYPES.ERROR,
    triggerTime: getTimestamp(),
    triggerPageUrl: getLocationHref(),
  });
}

/**
 * 【面试重点】处理资源加载错误
 * 
 * 资源加载错误的特点：
 * 1. 不会冒泡到 window.onerror
 * 2. 需要在捕获阶段监听
 * 3. 常见于图片、脚本、样式表加载失败
 * 
 * @param {Event} event - 错误事件
 */
function handleResourceError(event) {
  const target = event.target;
  
  // 只处理资源加载错误
  if (!target || (target !== window && !target.src && !target.href)) {
    return;
  }

  const tagName = target.tagName ? target.tagName.toLowerCase() : '';
  
  // 常见的资源标签
  if (!['img', 'script', 'link', 'audio', 'video', 'source'].includes(tagName)) {
    return;
  }

  const resourceUrl = target.src || target.href || '';
  
  const errorObj = {
    eventId: SENDID.RESOURCE,
    errMessage: `${tagName} resource load error`,
    errStack: '',
    triggerPageUrl: resourceUrl,
    resourceType: tagName,
    resourceUrl,
    outerHTML: target.outerHTML ? target.outerHTML.slice(0, 200) : '', // 限制长度
  };

  handleSendError(errorObj, 'resource');
}

/**
 * 初始化错误监控
 * 
 * 【面试重点】错误监控的完整方案：
 * 1. window.onerror - 捕获同步 JS 错误
 * 2. unhandledrejection - 捕获 Promise 错误
 * 3. error 事件捕获阶段 - 捕获资源加载错误
 * 4. console.error 重写 - 捕获手动打印的错误
 */
export function initError() {
  // 【面试重点】监听全局 JS 错误
  // window.onerror 可以捕获语法错误和运行时错误
  window.onerror = function(message, source, lineno, colno, error) {
    const errorObj = parseError(error || { message, stack: '' });
    errorObj.triggerPageUrl = source;
    errorObj.line = lineno;
    errorObj.col = colno;
    handleSendError(errorObj, 'js');
    
    // 返回 true 阻止默认的错误处理
    return false;
  };

  // 【面试重点】监听未处理的 Promise 拒绝
  // unhandledrejection 事件在 Promise 被拒绝但没有 catch 处理时触发
  window.addEventListener('unhandledrejection', (event) => {
    let message = '';
    let stack = '';
    
    const reason = event.reason;
    if (typeof reason === 'string') {
      message = reason;
    } else if (reason instanceof Error) {
      message = reason.message;
      stack = reason.stack || '';
    } else if (reason && typeof reason === 'object') {
      message = JSON.stringify(reason);
    } else {
      message = 'Unhandled Promise Rejection';
    }
    
    const errorObj = {
      eventId: SENDID.REJECT,
      errMessage: message,
      errStack: stack,
    };
    
    handleSendError(errorObj, 'promise');
  });

  // 【面试重点】监听资源加载错误
  // 资源加载错误不会冒泡，需要在捕获阶段监听
  window.addEventListener('error', handleResourceError, true);

  // 【面试重点】重写 console.error
  // 捕获开发者主动打印的错误信息
  if (console && console.error) {
    const originalConsoleError = console.error;
    console.error = function (...args) {
      // 避免捕获 SDK 自己的日志
      if (args[0] && typeof args[0] === 'string' && args[0].includes('[BurialPoint]')) {
        originalConsoleError.apply(console, args);
        return;
      }
      
      const errorObj = parseError(args);
      handleSendError(errorObj, 'console');
      originalConsoleError.apply(console, args);
    };
  }
}

/**
 * 清除错误记录（主要用于测试）
 */
export function clearErrorMap() {
  errorMap.clear();
}

/**
 * 获取错误记录数量
 * @returns {number} 错误记录数量
 */
export function getErrorCount() {
  return errorMap.size;
}
