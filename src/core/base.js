/**
 * 基础信息收集器
 * 负责收集设备、浏览器等基础信息
 */

import {
  SDK_VERSION,
  SDK_NAME,
  DEVICE_KEY,
  SESSION_KEY,
} from "../common/constants";
import { getLocationHref, getTimestamp } from "../utils/helpers";
import { eventBus } from "./eventBus";

class BaseInfo {
  constructor() {
    this.sdkVersion = SDK_VERSION;
    this.sdkName = SDK_NAME;
    this.sessionId = this.getSessionId();
    this.deviceId = this.getDeviceId();
    this.initInfo = null;
  }

  /**
   * 获取或生成会话ID
   */
  getSessionId() {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = `${Date.now()}-${Math.random().toString(36).substr(2)}`;
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  }

  /**
   * 获取或生成设备ID
   */
  getDeviceId() {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = `${Date.now()}-${Math.random().toString(36).substr(2)}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  }

  /**
   * 获取浏览器信息
   */
  getBrowserInfo() {
    const ua = navigator.userAgent;
    const browser = {
      name: "",
      version: "",
    };

    // 检测浏览器
    const browserRegexes = [
      { name: "Chrome", regex: /Chrome\/(\d+)/ },
      { name: "Firefox", regex: /Firefox\/(\d+)/ },
      { name: "Safari", regex: /Version\/(\d+).*Safari/ },
      { name: "Edge", regex: /Edge\/(\d+)/ },
      { name: "IE", regex: /(?:MSIE |Trident.*rv:)(\d+)/ },
    ];

    for (const { name, regex } of browserRegexes) {
      const match = ua.match(regex);
      if (match) {
        browser.name = name;
        browser.version = match[1];
        break;
      }
    }

    return browser;
  }

  /**
   * 获取操作系统信息
   */
  getOsInfo() {
    const ua = navigator.userAgent;
    const os = {
      name: "",
      version: "",
    };

    // 检测操作系统
    if (/(iPhone|iPad|iPod|iOS)/i.test(ua)) {
      os.name = "iOS";
      const match = ua.match(/OS ([\d_]+)/);
      if (match) os.version = match[1].replace(/_/g, ".");
    } else if (/Android/i.test(ua)) {
      os.name = "Android";
      const match = ua.match(/Android ([\d.]+)/);
      if (match) os.version = match[1];
    } else if (/Windows/i.test(ua)) {
      os.name = "Windows";
      const match = ua.match(/Windows NT ([\d.]+)/);
      if (match) os.version = match[1];
    } else if (/Mac OS X/i.test(ua)) {
      os.name = "macOS";
      const match = ua.match(/Mac OS X ([\d_.]+)/);
      if (match) os.version = match[1].replace(/_/g, ".");
    } else if (/Linux/i.test(ua)) {
      os.name = "Linux";
    }

    return os;
  }

  /**
   * 获取网络信息
   */
  getNetworkInfo() {
    const connection =
      navigator.connection ||
      navigator.mozConnection ||
      navigator.webkitConnection;
    if (!connection) return {};

    return {
      effectiveType: connection.effectiveType,
      rtt: connection.rtt,
      downlink: connection.downlink,
      saveData: connection.saveData,
    };
  }

  /**
   * 获取完整的基础信息
   */
  getInfo() {
    if (this.initInfo) return this.initInfo;

    this.initInfo = {
      sdkVersion: this.sdkVersion,
      sdkName: this.sdkName,
      sessionId: this.sessionId,
      deviceId: this.deviceId,
      url: getLocationHref(),
      timestamp: getTimestamp(),
      userAgent: navigator.userAgent,
      browser: this.getBrowserInfo(),
      os: this.getOsInfo(),
      screen: {
        width: window.screen.width,
        height: window.screen.height,
        colorDepth: window.screen.colorDepth,
        pixelRatio: window.devicePixelRatio,
      },
      network: this.getNetworkInfo(),
      language: navigator.language || navigator.userLanguage,
    };

    return this.initInfo;
  }
}

// 导出单例
export const baseInfo = new BaseInfo();

/**
 * 初始化基础信息
 */
export function initBase() {
  const info = baseInfo.getInfo();
  eventBus.emit("baseInfo", info);
  return info;
}
