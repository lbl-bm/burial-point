/**
 * PV统计模块
 * 负责收集页面访问量、停留时间等基础访问数据
 */

import { EVENTTYPES } from "../common/constants";
import { getLocationHref, getTimestamp } from "../utils/helpers";
import { eventBus } from "./eventBus";

// 记录页面加载时间
let pageStartTime = Date.now();

/**
 * 获取页面信息
 */
function getPageInfo() {
  return {
    url: getLocationHref(),
    title: document.title,
    referrer: document.referrer,
    screenWidth: window.screen.width,
    screenHeight: window.screen.height,
    devicePixelRatio: window.devicePixelRatio,
    timestamp: getTimestamp(),
  };
}

/**
 * 发送PV数据
 */
function sendPV() {
  const pvInfo = {
    type: "pv",
    pageInfo: getPageInfo(),
    timestamp: getTimestamp(),
  };

  // 发送PV数据
  eventBus.emit("pv", pvInfo);

  // 重置页面开始时间
  pageStartTime = Date.now();
}

/**
 * 发送页面停留时间数据
 */
function sendDwellTime() {
  const endTime = Date.now();
  const duration = endTime - pageStartTime;

  const dwellInfo = {
    type: "dwell",
    duration,
    pageInfo: getPageInfo(),
    timestamp: getTimestamp(),
  };

  // 使用sendBeacon确保数据发送
  const data = JSON.stringify({
    type: "dwell",
    data: dwellInfo,
  });

  if (navigator.sendBeacon) {
    navigator.sendBeacon("/burial/report", data);
  } else {
    // 降级处理
    eventBus.emit("dwell", dwellInfo);
  }
}

/**
 * 监听路由变化
 */
function listenRouteChange() {
  // 监听popstate事件
  window.addEventListener(EVENTTYPES.POPSTATE, () => {
    sendPV();
  });

  // 监听hashchange事件
  window.addEventListener(EVENTTYPES.HASHCHANGE, () => {
    sendPV();
  });

  // 重写history方法
  const originalPushState = window.history.pushState;
  const originalReplaceState = window.history.replaceState;

  window.history.pushState = function (...args) {
    originalPushState.apply(window.history, args);
    sendPV();
  };

  window.history.replaceState = function (...args) {
    originalReplaceState.apply(window.history, args);
    sendPV();
  };
}

/**
 * 初始化PV统计
 */
export function initPv() {
  // 发送首次PV
  sendPV();

  // 监听路由变化
  listenRouteChange();

  // 监听页面可见性变化
  document.addEventListener(EVENTTYPES.VISIBILITYCHANGE, () => {
    if (document.visibilityState === "hidden") {
      sendDwellTime();
    } else if (document.visibilityState === "visible") {
      pageStartTime = Date.now();
    }
  });

  // 监听页面卸载
  window.addEventListener(EVENTTYPES.BEFOREUNLOAD, () => {
    sendDwellTime();
  });

  // 监听页面隐藏
  window.addEventListener(EVENTTYPES.PAGEHIDE, () => {
    sendDwellTime();
  });
}
