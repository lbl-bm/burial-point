/**
 * 白屏检测模块
 * 
 * 【面试重点】白屏检测的设计思想：
 * 
 * 1. 什么是白屏？
 *    - 页面打开后，用户看到的是空白页面
 *    - 可能原因：JS 报错、资源加载失败、渲染阻塞等
 * 
 * 2. 检测方法：17点采样法
 *    - 在页面上选取 17 个采样点（横向 9 个 + 纵向 8 个）
 *    - 检测每个点对应的 DOM 元素
 *    - 如果所有点都是容器节点（html/body/#app/#root），则判定为白屏
 * 
 * 3. 为什么是 17 个点？
 *    - 覆盖页面的主要区域
 *    - 横向：10% 到 90% 的位置，间隔 10%
 *    - 纵向：12.5% 到 87.5% 的位置，间隔 12.5%
 * 
 * 4. 骨架屏支持
 *    - 骨架屏本身就是空内容，会被误判为白屏
 *    - 通过对比前后 DOM 结构来判断
 */

import { eventBus } from './eventBus';
import { getTimestamp } from '../utils/helpers';

// 状态码
const STATUS_CODE = {
  OK: 'ok',
  ERROR: 'error',
};

/**
 * 白屏检测类
 */
class WhiteScreen {
  constructor() {
    // 【面试重点】默认容器节点列表
    // 这些节点被认为是"空"的，不包含实际内容
    this.containerElements = ['html', 'body', '#app', '#root', '#container'];
    // 骨架屏选择器（用于骨架屏项目）
    this.skeletonSelector = null;
    // 是否已检测
    this.hasDetected = false;
    // 配置项
    this.options = {};
  }

  /**
   * 初始化白屏检测
   * 
   * @param {Object} options - 配置项
   * @param {Array} options.containerElements - 容器元素选择器列表
   * @param {string} options.skeletonSelector - 骨架屏选择器
   * @param {boolean} options.skeletonProject - 是否为骨架屏项目
   * @param {Function} options.onWhiteScreen - 白屏回调
   */
  init(options = {}) {
    this.options = options;
    
    if (options.containerElements) {
      this.containerElements = [
        ...this.containerElements,
        ...options.containerElements,
      ];
    }
    
    if (options.skeletonSelector) {
      this.skeletonSelector = options.skeletonSelector;
    }

    // 【面试重点】在页面加载完成后进行检测
    // 延迟执行，等待首屏内容渲染
    if (document.readyState === 'complete') {
      this.startDetection();
    } else {
      window.addEventListener('load', () => {
        // 延迟 1 秒检测，确保页面内容已渲染
        setTimeout(() => this.startDetection(), 1000);
      });
    }
  }

  /**
   * 开始白屏检测
   */
  startDetection() {
    if (this.hasDetected) return;
    this.hasDetected = true;

    // 骨架屏项目使用特殊检测方式
    if (this.options.skeletonProject) {
      this.detectWithSkeleton();
    } else {
      this.detectWhiteScreen();
    }
  }

  /**
   * 【面试重点】17点采样法检测白屏
   * 
   * 采样点分布：
   * - 横向：9 个点，从 10% 到 90%，间隔 10%
   * - 纵向：8 个点，从 12.5% 到 87.5%，间隔 12.5%
   * 
   * 检测逻辑：
   * 1. 使用 document.elementsFromPoint 获取每个采样点的元素
   * 2. 判断元素是否为容器节点
   * 3. 如果所有 17 个点都是容器节点，则判定为白屏
   */
  detectWhiteScreen() {
    const { innerWidth, innerHeight } = window;
    let emptyPoints = 0;
    const totalPoints = 17;

    // 【面试重点】横向采样：9 个点
    // 位置：10%, 20%, 30%, 40%, 50%, 60%, 70%, 80%, 90%
    for (let i = 1; i <= 9; i++) {
      const x = (innerWidth * i) / 10;
      const y = innerHeight / 2; // 垂直居中
      
      if (this.isContainerElement(x, y)) {
        emptyPoints++;
      }
    }

    // 【面试重点】纵向采样：8 个点（不包括中心点，避免重复）
    // 位置：12.5%, 25%, 37.5%, 50%, 62.5%, 75%, 87.5%（排除 50%）
    for (let i = 1; i <= 8; i++) {
      // 跳过 50% 的位置（与横向中心点重复）
      if (i === 4) continue;
      
      const x = innerWidth / 2; // 水平居中
      const y = (innerHeight * i) / 8;
      
      if (this.isContainerElement(x, y)) {
        emptyPoints++;
      }
    }

    // 【面试重点】判定白屏
    // 如果所有采样点都是容器节点，则判定为白屏
    const isWhiteScreen = emptyPoints >= totalPoints - 1; // 允许 1 个点的误差

    const result = {
      type: 'whiteScreen',
      status: isWhiteScreen ? STATUS_CODE.ERROR : STATUS_CODE.OK,
      emptyPoints,
      totalPoints,
      pageUrl: window.location.href,
      timestamp: getTimestamp(),
    };

    // 发送检测结果
    eventBus.emit('performance', result);

    // 白屏回调
    if (isWhiteScreen && typeof this.options.onWhiteScreen === 'function') {
      this.options.onWhiteScreen(result);
    }

    return result;
  }

  /**
   * 检测指定坐标点是否为容器元素
   * 
   * 【面试重点】document.elementsFromPoint
   * - 返回指定坐标点上的所有元素（从上到下排列）
   * - 第一个元素是最上层的元素
   * 
   * @param {number} x - X 坐标
   * @param {number} y - Y 坐标
   * @returns {boolean} 是否为容器元素
   */
  isContainerElement(x, y) {
    // 获取坐标点上的所有元素
    const elements = document.elementsFromPoint(x, y);
    
    if (elements.length === 0) {
      return true; // 没有元素，视为空
    }

    // 获取最上层元素
    const topElement = elements[0];
    
    // 判断是否为容器元素
    return this.isContainer(topElement);
  }

  /**
   * 判断元素是否为容器节点
   * 
   * @param {HTMLElement} element - DOM 元素
   * @returns {boolean} 是否为容器节点
   */
  isContainer(element) {
    if (!element) return true;

    const tagName = element.tagName.toLowerCase();
    const id = element.id ? `#${element.id}` : '';
    const className = element.className 
      ? `.${element.className.split(' ').join('.')}`
      : '';

    // 检查标签名、ID 和类名是否匹配容器元素
    return this.containerElements.some(selector => {
      const lowerSelector = selector.toLowerCase();
      return (
        lowerSelector === tagName ||
        lowerSelector === id ||
        (className && className.includes(lowerSelector))
      );
    });
  }

  /**
   * 【面试重点】骨架屏白屏检测
   * 
   * 骨架屏的特点：
   * - 初始显示骨架屏（灰色块），等待内容加载
   * - 骨架屏本身会被误判为白屏
   * 
   * 检测策略：
   * 1. 首次记录骨架屏的 DOM 结构
   * 2. 延迟后再次检测
   * 3. 如果 DOM 结构没有变化，判定为白屏
   */
  detectWithSkeleton() {
    // 获取初始 DOM 快照
    const initialDOM = this.getDOMSnapshot();
    
    // 延迟 3 秒后再次检测
    setTimeout(() => {
      const currentDOM = this.getDOMSnapshot();
      
      // 比较 DOM 结构
      const isWhiteScreen = this.compareDOMSnapshots(initialDOM, currentDOM);

      const result = {
        type: 'whiteScreen',
        status: isWhiteScreen ? STATUS_CODE.ERROR : STATUS_CODE.OK,
        skeletonDetection: true,
        pageUrl: window.location.href,
        timestamp: getTimestamp(),
      };

      eventBus.emit('performance', result);

      if (isWhiteScreen && typeof this.options.onWhiteScreen === 'function') {
        this.options.onWhiteScreen(result);
      }
    }, 3000);
  }

  /**
   * 获取 DOM 快照
   * 
   * @returns {string} DOM 结构字符串
   */
  getDOMSnapshot() {
    // 获取骨架屏元素或 body
    const container = this.skeletonSelector
      ? document.querySelector(this.skeletonSelector)
      : document.body;
    
    if (!container) return '';
    
    // 返回子元素的结构信息
    return Array.from(container.children)
      .map(child => `${child.tagName}${child.id ? '#' + child.id : ''}`)
      .join(',');
  }

  /**
   * 比较两个 DOM 快照
   * 
   * @param {string} initial - 初始快照
   * @param {string} current - 当前快照
   * @returns {boolean} DOM 结构是否相同（相同表示可能白屏）
   */
  compareDOMSnapshots(initial, current) {
    // 如果 DOM 结构完全相同，可能是白屏
    return initial === current;
  }

  /**
   * 手动触发白屏检测
   * 适用于 SPA 应用路由切换后的检测
   */
  manualDetect() {
    this.hasDetected = false;
    this.detectWhiteScreen();
  }
}

// 导出单例
const _support = window.__burialPoint__ || (window.__burialPoint__ = {});
export const whiteScreen = _support.whiteScreen || (_support.whiteScreen = new WhiteScreen());

/**
 * 初始化白屏检测
 * @param {Object} options - 配置项
 */
export function initWhiteScreen(options) {
  whiteScreen.init(options);
}

export default whiteScreen;
