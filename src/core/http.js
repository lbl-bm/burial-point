/**
 * HTTP请求监控模块
 * 负责拦截和监控XMLHttpRequest和Fetch请求
 */

import { EVENTTYPES } from "../common/constants";
import { eventBus } from "./eventBus";

/**
 * 判断是否需要忽略的请求
 * @param {string} url - 请求URL
 */
function isIgnoreHttp(url) {
  if (!url) return true;

  // 忽略埋点上报请求
  if (url.indexOf("/burial/report") > -1) return true;

  // 忽略静态资源请求
  const ignoreExtensions = [
    ".js",
    ".css",
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".svg",
  ];
  if (ignoreExtensions.some((ext) => url.indexOf(ext) > -1)) return true;

  return false;
}

/**
 * 拦截Fetch请求
 */
function interceptFetch() {
  const originalFetch = window.fetch;

  window.fetch = function (input, init = {}) {
    const startTime = Date.now();
    const url = typeof input === "string" ? input : input.url;

    if (isIgnoreHttp(url)) {
      return originalFetch(input, init);
    }

    const fetchInfo = {
      type: "http",
      subType: "fetch",
      method: init.method || "GET",
      url,
      body: init.body,
      startTime,
    };

    return originalFetch(input, init)
      .then((response) => {
        fetchInfo.endTime = Date.now();
        fetchInfo.duration = fetchInfo.endTime - startTime;
        fetchInfo.status = response.status;
        fetchInfo.success = response.ok;

        eventBus.emit("http", fetchInfo);
        return response;
      })
      .catch((error) => {
        fetchInfo.endTime = Date.now();
        fetchInfo.duration = fetchInfo.endTime - startTime;
        fetchInfo.status = 0;
        fetchInfo.success = false;
        fetchInfo.error = error.message;

        eventBus.emit("http", fetchInfo);
        throw error;
      });
  };
}

/**
 * 拦截XMLHttpRequest请求
 */
function interceptXHR() {
  const originalXHR = window.XMLHttpRequest;
  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  window.XMLHttpRequest = function () {
    const xhr = new originalXHR();
    const startTime = Date.now();
    let method = "";
    let url = "";

    const xhrInfo = {
      type: "http",
      subType: "xhr",
      startTime,
    };

    xhr.addEventListener(EVENTTYPES.READYSTATECHANGE, function () {
      if (xhr.readyState === 4) {
        xhrInfo.endTime = Date.now();
        xhrInfo.duration = xhrInfo.endTime - startTime;
        xhrInfo.status = xhr.status;
        xhrInfo.success = xhr.status >= 200 && xhr.status < 300;

        if (!xhrInfo.success) {
          xhrInfo.error = xhr.statusText;
        }

        eventBus.emit("http", xhrInfo);
      }
    });

    xhr.open = function (...args) {
      method = args[0];
      url = args[1];
      if (!isIgnoreHttp(url)) {
        xhrInfo.method = method;
        xhrInfo.url = url;
      }
      originalOpen.apply(xhr, args);
    };

    xhr.send = function (body) {
      if (!isIgnoreHttp(url)) {
        xhrInfo.body = body;
      }
      originalSend.call(xhr, body);
    };

    return xhr;
  };
}

/**
 * 初始化HTTP请求监控
 */
export function initHttp() {
  // 拦截Fetch请求
  interceptFetch();

  // 拦截XMLHttpRequest请求
  interceptXHR();
}
