/**
 * 事件监控模块
 * 负责监听和处理用户交互事件
 */

import { EVENTTYPES } from "../common/constant";
import {
  getLocationHref,
  getTimestamp,
  throttle,
  debounce,
} from "../utils/helpers";
import { eventBus } from "./eventBus";

/**
 * 获取元素的选择器路径
 * @param {HTMLElement} element - DOM元素
 */
function getElementPath(element) {
  if (!element || !element.tagName) return "";

  const path = [];
  let currentElement = element;

  while (currentElement) {
    let selector = currentElement.tagName.toLowerCase();

    if (currentElement.id) {
      selector += `#${currentElement.id}`;
      path.unshift(selector);
      break;
    } else {
      let className = currentElement.className;
      if (className && typeof className === "string") {
        selector += `.${className.split(" ").join(".")}`;
      }

      let sameTagSiblings = Array.from(
        currentElement.parentElement?.children || []
      ).filter((el) => el.tagName === currentElement.tagName);

      if (sameTagSiblings.length > 1) {
        let index = sameTagSiblings.indexOf(currentElement) + 1;
        selector += `:nth-child(${index})`;
      }

      path.unshift(selector);
    }

    currentElement = currentElement.parentElement;
    if (!currentElement || currentElement === document.body) break;
  }

  return path.join(" > ");
}

/**
 * 获取元素信息
 * @param {HTMLElement} element - DOM元素
 */
function getElementInfo(element) {
  if (!element) return {};

  const { id, className, nodeName, innerText } = element;
  return {
    tag: nodeName.toLowerCase(),
    id: id || "",
    className: typeof className === "string" ? className : "",
    text: innerText ? innerText.slice(0, 50) : "",
    path: getElementPath(element),
  };
}

/**
 * 处理点击事件
 * @param {MouseEvent} event - 点击事件对象
 */
function handleClick(event) {
  const target = event.target;
  if (!target) return;

  const elementInfo = getElementInfo(target);
  const clickInfo = {
    type: "behavior",
    subType: "click",
    elementInfo,
    pageInfo: {
      url: getLocationHref(),
      title: document.title,
    },
    timestamp: getTimestamp(),
    position: {
      x: event.pageX,
      y: event.pageY,
    },
  };

  eventBus.emit("behavior", clickInfo);
}

/**
 * 处理输入事件
 * @param {Event} event - 输入事件对象
 */
const handleInput = debounce((event) => {
  const target = event.target;
  if (!target) return;

  // 不收集密码输入
  if (target.type === "password") return;

  const elementInfo = getElementInfo(target);
  const inputInfo = {
    type: "behavior",
    subType: "input",
    elementInfo,
    pageInfo: {
      url: getLocationHref(),
      title: document.title,
    },
    timestamp: getTimestamp(),
  };

  eventBus.emit("behavior", inputInfo);
}, 500);

/**
 * 处理滚动事件
 */
const handleScroll = throttle(() => {
  const scrollInfo = {
    type: "behavior",
    subType: "scroll",
    position: {
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      scrollHeight: document.documentElement.scrollHeight,
      clientHeight: document.documentElement.clientHeight,
    },
    pageInfo: {
      url: getLocationHref(),
      title: document.title,
    },
    timestamp: getTimestamp(),
  };

  eventBus.emit("behavior", scrollInfo);
}, 500);

/**
 * 初始化事件监听
 */
export function initEvent() {
  // 监听点击事件
  window.addEventListener(EVENTTYPES.CLICK, handleClick, true);

  // 监听输入事件
  const inputElements = document.querySelectorAll("input, textarea");
  inputElements.forEach((element) => {
    element.addEventListener(EVENTTYPES.INPUT, handleInput);
  });

  // 监听滚动事件
  window.addEventListener(EVENTTYPES.SCROLL, handleScroll);

  // 监听页面可见性变化
  document.addEventListener(EVENTTYPES.VISIBILITYCHANGE, () => {
    const visibilityInfo = {
      type: "behavior",
      subType: "visibility",
      state: document.visibilityState,
      pageInfo: {
        url: getLocationHref(),
        title: document.title,
      },
      timestamp: getTimestamp(),
    };

    eventBus.emit("behavior", visibilityInfo);
  });
}
