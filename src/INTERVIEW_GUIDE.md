# 前端监控埋点 SDK 面试指南

本文档总结了 SDK 中的关键设计和实现细节，帮助你准备面试。

## 一、用户行为收集（Breadcrumb）

### 1.1 设计思想

用户行为栈是一种记录用户操作轨迹的机制，主要用于：
- 错误上报时附带用户行为，帮助复现问题
- 分析用户操作路径
- 追踪导致问题的操作序列

### 1.2 核心设计点

#### 固定容量栈（FIFO）
```javascript
// 默认最多存储 20 条行为记录
this.maxBreadcrumbs = 20;

// 超出容量时，移除最早的记录
if (this.stack.length >= this.maxBreadcrumbs) {
  this.shift(); // FIFO - 先进先出
}
```

**为什么要限制容量？**
- 防止内存溢出
- 只保留最近的行为记录，与当前问题最相关
- 减少上报数据量

#### Hook 机制
```javascript
// beforePushBreadcrumb 允许过滤和修改行为数据
if (typeof this.beforePushBreadcrumb === 'function') {
  const result = this.beforePushBreadcrumb(data);
  if (!result) return; // 返回 falsy 值则不添加
}
```

**应用场景：**
- 过滤敏感信息（如密码输入）
- 忽略不重要的行为
- 添加额外的上下文信息

#### 行为分类
```javascript
const BREADCRUMB_TYPES = {
  HTTP: 'http',           // HTTP 请求
  CLICK: 'click',         // 用户点击
  ROUTE: 'route',         // 路由变化
  RESOURCE: 'resource',   // 资源加载
  CODEERROR: 'codeerror', // 代码错误
  CUSTOM: 'custom',       // 自定义
};
```

### 1.3 面试常见问题

**Q: 为什么要按时间排序？**
A: 因为异步操作可能导致添加顺序与实际发生顺序不一致，排序确保行为轨迹的时间线正确。

**Q: 单例模式的意义？**
A: 全局只有一个行为栈实例，确保不同模块记录的行为都在同一个栈中，便于统一管理和上报。

---

## 二、性能指标收集

### 2.1 Web Vitals 核心指标

| 指标 | 全称 | 衡量内容 | 良好阈值 |
|------|------|----------|----------|
| LCP | Largest Contentful Paint | 最大内容绘制时间 | < 2.5s |
| FID | First Input Delay | 首次输入延迟 | < 100ms |
| CLS | Cumulative Layout Shift | 累计布局偏移 | < 0.1 |
| FCP | First Contentful Paint | 首次内容绘制 | < 1.8s |
| TTFB | Time To First Byte | 首字节时间 | < 800ms |

### 2.2 核心实现

#### LCP 最大内容绘制
```javascript
// 使用 PerformanceObserver 监听
const observer = new PerformanceObserver(entryHandler);
observer.observe({ type: 'largest-contentful-paint', buffered: true });

// LCP 可能多次触发，取最后一次
// 用户交互后停止收集
['keydown', 'click'].forEach((type) => {
  window.addEventListener(type, stopListening, { once: true });
});
```

**面试要点：**
- LCP 会在检测到更大元素时多次触发
- 用户交互（点击、滚动、键盘输入）后停止报告
- buffered: true 可以获取页面加载时已发生的条目

#### FID 首次输入延迟
```javascript
// FID = processingStart - startTime
const value = entry.processingStart - entry.startTime;
```

**为什么会有输入延迟？**
- 主线程正在执行其他任务（如解析 JS）
- 浏览器无法立即响应用户输入

#### CLS 累计布局偏移
```javascript
// 会话窗口规则：
// 1. 与上一条目间隔小于 1 秒
// 2. 与会话第一条目间隔小于 5 秒
if (
  sessionValue &&
  entry.startTime - lastSessionEntry.startTime < 1000 &&
  entry.startTime - firstSessionEntry.startTime < 5000
) {
  sessionValue += entry.value;
} else {
  // 开始新会话
  sessionValue = entry.value;
}
```

**只计算"意外"布局偏移：**
```javascript
// hadRecentInput 为 true 表示是用户交互引起的，应该忽略
if (!entry.hadRecentInput) {
  // 计算布局偏移
}
```

### 2.3 首屏时间（FSP）计算

```javascript
// 使用 MutationObserver 监听 DOM 变化
const observer = new MutationObserver((mutationList) => {
  for (const mutation of mutationList) {
    if (mutation.addedNodes.length && isInScreen(mutation.target)) {
      // 记录首屏内的 DOM 变化时间
      entry.startTime = Date.now();
    }
  }
});

// 监听整个文档
observer.observe(document, {
  childList: true,
  subtree: true,
});
```

**为什么不用 load 事件？**
- load 事件包含所有资源加载完成的时间
- 首屏时间应该只计算用户可见区域的内容

### 2.4 资源缓存判断

```javascript
function isCache(entry) {
  // transferSize 为 0：来自内存缓存或 Service Worker
  // encodedBodySize 为 0：304 响应（磁盘缓存）
  return entry.transferSize === 0 || 
         (entry.transferSize !== 0 && entry.encodedBodySize === 0);
}
```

---

## 三、数据上报

### 3.1 上报方式优先级

1. **sendBeacon**（最优先）
2. **图片打点**（降级方案）
3. **Fetch POST**（兜底）

### 3.2 sendBeacon 的优势

```javascript
// sendBeacon 专门为页面卸载设计
navigator.sendBeacon(url, payload);
```

**优势：**
- 不阻塞页面卸载
- 保证数据发送成功（即使页面已关闭）
- 异步执行，不影响用户体验
- 浏览器会保证在页面卸载前发送完成

### 3.3 图片打点

```javascript
const img = new Image();
img.src = `${url}?data=${encodeURIComponent(JSON.stringify(data))}`;
```

**优势：**
- 跨域无限制
- 不需要等待响应
- 兼容性好

**劣势：**
- 只能发送 GET 请求
- 数据量受 URL 长度限制

### 3.4 异步处理优化

```javascript
// 使用 requestIdleCallback 在浏览器空闲时执行
if ('requestIdleCallback' in window) {
  requestIdleCallback((deadline) => {
    if (deadline.timeRemaining() > 0) {
      flush();
    }
  });
}
```

**timeRemaining() 是什么？**
- 返回当前空闲时间的剩余毫秒数
- 有剩余时间才执行任务，避免影响关键渲染

### 3.5 重试机制（指数退避）

```javascript
const delay = this.options.retryDelay * Math.pow(2, retryCount);
setTimeout(() => {
  this.send(data, retryCount + 1);
}, delay);
```

**指数退避算法：**
- 第1次重试：延迟 1s
- 第2次重试：延迟 2s
- 第3次重试：延迟 4s
- 防止服务器过载

---

## 四、白屏检测

### 4.1 17点采样法

```javascript
// 横向：9 个点，从 10% 到 90%
for (let i = 1; i <= 9; i++) {
  const x = (innerWidth * i) / 10;
  const y = innerHeight / 2;
  if (this.isContainerElement(x, y)) {
    emptyPoints++;
  }
}

// 纵向：8 个点
for (let i = 1; i <= 8; i++) {
  const x = innerWidth / 2;
  const y = (innerHeight * i) / 8;
  if (this.isContainerElement(x, y)) {
    emptyPoints++;
  }
}

// 如果所有点都是容器节点，判定为白屏
const isWhiteScreen = emptyPoints >= 17;
```

### 4.2 使用 elementsFromPoint

```javascript
// 返回指定坐标点上的所有元素（从上到下排列）
const elements = document.elementsFromPoint(x, y);
const topElement = elements[0]; // 最上层元素
```

### 4.3 骨架屏支持

```javascript
// 骨架屏项目：对比前后 DOM 结构
const initialDOM = this.getDOMSnapshot();
setTimeout(() => {
  const currentDOM = this.getDOMSnapshot();
  // 如果 DOM 结构没有变化，判定为白屏
  const isWhiteScreen = initialDOM === currentDOM;
}, 3000);
```

---

## 五、错误监控

### 5.1 错误类型分类

| 类型 | 监听方式 | 说明 |
|------|----------|------|
| JS 运行时错误 | window.onerror | 捕获同步 JS 错误 |
| Promise 错误 | unhandledrejection | 未捕获的 Promise 拒绝 |
| 资源加载错误 | error 事件（捕获阶段） | 图片、脚本、样式加载失败 |
| 控制台错误 | console.error 重写 | 手动打印的错误 |

### 5.2 错误去重机制

```javascript
// 生成错误唯一标识
const errorUid = generateErrorUid(
  `${errorType}-${errMessage}-${fileName}-${line}-${col}`
);

// 使用 Map 存储已上报的错误
if (hasErrorExist(errorUid)) {
  return; // 跳过重复错误
}
recordError(errorUid);
```

**为什么要去重？**
- 避免重复上报相同错误
- 减少服务器压力
- 降低数据存储成本

### 5.3 堆栈解析

```javascript
// Chrome 堆栈格式
const rChromeCallStack = /^\s*at\s*([^(]+)\s*\((.+?):(\d+):(\d+)\)$/;
// "    at functionName (filename:line:column)"

// Firefox 堆栈格式
const rMozlliaCallStack = /^\s*([^@]*)@(.+?):(\d+):(\d+)$/;
// "functionName@filename:line:column"
```

### 5.4 资源加载错误捕获

```javascript
// 资源加载错误不会冒泡，需要在捕获阶段监听
window.addEventListener('error', handleResourceError, true);

function handleResourceError(event) {
  const target = event.target;
  // 只处理资源标签
  if (['img', 'script', 'link', 'audio', 'video'].includes(target.tagName)) {
    // 上报错误
  }
}
```

---

## 六、常见面试问题

### Q1: 你们的 SDK 是如何保证数据不丢失的？

A: 多重保障机制：
1. **sendBeacon 优先**：页面卸载时也能保证发送
2. **图片打点降级**：sendBeacon 失败时使用
3. **批量上报**：减少请求次数，提高成功率
4. **重试机制**：失败后指数退避重试
5. **visibilitychange 监听**：页面隐藏时立即上报

### Q2: 如何避免 SDK 影响业务性能？

A: 多种优化策略：
1. **requestIdleCallback**：在浏览器空闲时处理
2. **异步队列**：不阻塞主线程
3. **批量上报**：减少 HTTP 请求次数
4. **数据采样**：可配置采样率
5. **数据大小限制**：超过限制的数据会被过滤

### Q3: 你们的首屏时间是怎么计算的？

A: 使用 MutationObserver 监听 DOM 变化：
1. 监听文档的 DOM 变化
2. 判断新增节点是否在首屏内（getBoundingClientRect）
3. 记录首屏内节点的渲染时间
4. 页面完全加载后，取最大渲染时间作为首屏时间

### Q4: Web Vitals 中的 CLS 是怎么计算的？

A: 采用"会话窗口"算法：
1. 将布局偏移分组为会话窗口
2. 会话规则：间隔不超过 1 秒，总时长不超过 5 秒
3. 只计算非用户交互引起的偏移（hadRecentInput = false）
4. CLS 取最大的会话窗口值

### Q5: 错误上报如何避免重复？

A: 基于 hash 的去重机制：
1. 将错误类型、消息、文件名、行号、列号拼接成字符串
2. 生成 hash 作为唯一标识
3. 使用 Map 存储已上报的错误 hash
4. 上报前检查 hash 是否存在

---

## 七、代码亮点总结

1. **用户行为栈**：固定容量 + FIFO + Hook 机制
2. **Web Vitals**：完整实现 5 大核心指标 + 首屏时间
3. **数据上报**：sendBeacon > 图片打点 > Fetch 三级降级
4. **白屏检测**：17点采样法 + 骨架屏支持
5. **错误去重**：hash + Map 防止重复上报
6. **性能优化**：requestIdleCallback + 异步队列

这些设计点都是面试中的高频考点，建议结合代码深入理解。
