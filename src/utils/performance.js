// 性能监控和工具函数

// 节流函数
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

// 防抖函数
export function debounce(func, wait) {
  let timeout;
  return function (...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      func.apply(this, args);
    }, wait);
  };
}

// 监控页面性能指标
export function monitorPagePerformance() {
  return new Promise((resolve) => {
    // 使用 requestIdleCallback 或 setTimeout 确保在页面完全加载后执行
    const onLoadComplete = () => {
      setTimeout(() => {
        const performance = window.performance;
        if (!performance) {
          resolve(null);
          return;
        }

        // 使用 Performance API 获取性能数据
        const performanceData = {};
        
        // 使用 Navigation Timing API Level 2
        if (performance.getEntriesByType && performance.getEntriesByType('navigation').length > 0) {
          const navEntry = performance.getEntriesByType('navigation')[0];
          
          // 页面加载总时间
          performanceData.loadTime = navEntry.loadEventEnd - navEntry.startTime;
          // DOM 准备时间
          performanceData.domReadyTime = navEntry.domContentLoadedEventEnd - navEntry.startTime;
          // DNS 查询时间
          performanceData.dnsTime = navEntry.domainLookupEnd - navEntry.domainLookupStart;
          // TCP 连接时间
          performanceData.tcpTime = navEntry.connectEnd - navEntry.connectStart;
          // 请求响应时间
          performanceData.responseTime = navEntry.responseEnd - navEntry.responseStart;
          // DOM 解析时间
          performanceData.domParseTime = navEntry.domComplete - navEntry.domInteractive;
          // 白屏时间
          performanceData.whiteScreenTime = navEntry.responseStart - navEntry.startTime;
          // 资源加载时间
          performanceData.resourceTime = navEntry.loadEventEnd - navEntry.domContentLoadedEventEnd;
          // 页面重定向次数
          performanceData.redirectCount = navEntry.redirectCount;
          // 页面重定向耗时
          performanceData.redirectTime = navEntry.redirectEnd - navEntry.redirectStart;
        } 
        // 回退到旧版 API，兼容旧版浏览器
        else if (performance.timing) {
          const timing = performance.timing;
          
          performanceData.loadTime = timing.loadEventEnd - timing.navigationStart;
          performanceData.domReadyTime = timing.domContentLoadedEventEnd - timing.navigationStart;
          performanceData.dnsTime = timing.domainLookupEnd - timing.domainLookupStart;
          performanceData.tcpTime = timing.connectEnd - timing.connectStart;
          performanceData.responseTime = timing.responseEnd - timing.responseStart;
          performanceData.domParseTime = timing.domComplete - timing.domLoading;
          performanceData.whiteScreenTime = timing.responseStart - timing.navigationStart;
          performanceData.resourceTime = timing.loadEventEnd - timing.domContentLoadedEventEnd;
          performanceData.redirectCount = performance.navigation ? performance.navigation.redirectCount : 0;
          performanceData.redirectTime = timing.redirectEnd - timing.redirectStart;
        }
        
        // 首次渲染时间 (使用单独的函数获取)
        performanceData.firstPaintTime = getFirstPaintTime();
        
        resolve(performanceData);
      }, 0);
    };

    if (document.readyState === 'complete') {
      onLoadComplete();
    } else {
      window.addEventListener('load', onLoadComplete);
    }
  });
}

// 获取首次渲染时间
function getFirstPaintTime() {
  const performance = window.performance;
  
  // 尝试使用 Paint Timing API
  if (performance && performance.getEntriesByType) {
    const paintMetrics = performance.getEntriesByType('paint');
    const firstPaint = paintMetrics.find(entry => entry.name === 'first-paint');
    if (firstPaint) {
      return firstPaint.startTime;
    }
  }
  
  // 回退到传统方法
  if (performance && performance.timing) {
    return performance.timing.domLoading - performance.timing.navigationStart;
  }
  
  return null;
}

// 监控资源加载性能
export function monitorResourceTiming() {
  return new Promise((resolve) => {
    window.addEventListener('load', () => {
      setTimeout(() => {
        const resources = [];
        if (window.performance && window.performance.getEntriesByType) {
          const resourceEntries = window.performance.getEntriesByType('resource');
          resourceEntries.forEach(entry => {
            resources.push({
              name: entry.name,
              entryType: entry.entryType,
              startTime: entry.startTime,
              duration: entry.duration,
              initiatorType: entry.initiatorType,
              size: entry.transferSize || 0,
            });
          });
        }
        resolve(resources);
      }, 0);
    });
  });
}