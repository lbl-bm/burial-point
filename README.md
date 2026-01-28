# 前端埋点业务组件 (BurialPoint)

## 安装与集成

- 直接引入：将整个 burialPoint 文件夹复制到你的项目中，然后安装必要的依赖：

```bash
npm install axios browser-cookies ua-parser-js uuidl
```

- 将组件发布为 npm 包（to do），然后安装：

```bash
npm install @burialPoint
```

## 基本用法

```javascript
import { BurialPoint } from "./libs/burialPoint/src/index.js";

// 创建埋点实例
const burialPoint = new BurialPoint({
  // 应用标识
  appId: "your-app-id",
  // 用户ID（可选）
  userId: "user-123",
  // 上报配置
  report: {
    url: "https://your-api.com/collect",
    batchSize: 10,
    batchWait: 1000,
  },
});

// 手动上报自定义事件
burialPoint.track("button_click", {
  buttonId: "submit-btn",
  buttonName: "提交按钮",
});
```

## React 组件集成

在 React 应用中，我们提供了一个 Provider 组件，方便在整个应用中使用埋点功能：

```jsx
// App.jsx
// App.jsx
import BurialPointProvider from "BurialPointProvider";

function App() {
  return (
    <BurialPointProvider
      appId="your-app-id"
      reportUrl="https://Url"
      options={{
        batchSize: 10,
        batchWait: 1000,
      }}
    >
      {/* 你的应用组件 */}
      <YourApp />
    </BurialPointProvider>
  );
}

// 在子组件中使用
import { useBurialPoint } from "BurialPointProvider";

function Button() {
  const { track } = useBurialPoint();

  const handleClick = () => {
    // 业务逻辑...

    // 记录点击事件
    track("button_click", {
      buttonId: "login-button",
      page: "login",
    });
  };

  return <button onClick={handleClick}>登录</button>;
}
```

## API 文档

### 1. 构造函数

```javascript
const burialPoint = new BurialPoint(config);
```

### 2. 配置选项

```javascript
const config = {
  // 必填，应用标识
  appId: "your-app-id",

  // 可选，用户标识
  userId: "user-123",

  // 可选，存储配置
  storage: {
    type: "local", // local, session, cookie
    prefix: "bp_", // 存储键前缀
    expire: 7 * 24 * 60 * 60 * 1000, // 过期时间
  },

  // 可选，上报配置
  report: {
    url: "https://api.example.com/collect",
    method: "POST", // 上报方法
    batchSize: 10, // 批量上报数量
    batchWait: 1000, // 等待时间(ms)
    retryTimes: 3, // 重试次数
    retryDelay: 1000, // 重试延迟(ms)
    headers: {
      // 自定义请求头
      "X-Custom-Header": "value",
    },
  },

  // 可选，性能配置
  performance: {
    throttleWait: 1000, // 节流时间
    debounceWait: 1000, // 防抖时间
  },

  // 可选，属性追踪配置（半自动埋点）
  attributeTrack: {
    enabled: true, // 是否启用属性追踪
    eventTypes: ["click"], // 要监听的事件类型
    attributeName: "data-track", // 用于标记需要追踪的元素的属性名
  },

  // 可选，是否自动监控页面性能
  autoMonitorPerformance: false,

  // 可选，是否自动收集错误信息
  autoCollectError: true,

  // 可选，是否自动收集用户行为
  autoCollectBehavior: true,

  // 可选，是否自动收集页面访问信息
  autoCollectPV: true,
};
```

### 3. 方法

- 事件追踪

```javascript
// 追踪自定义事件
burialPoint.track(eventName, data);

// 示例：追踪按钮点击
burialPoint.track("button_click", {
  buttonId: "submit",
  position: "header",
});

// 示例：追踪表单提交
burialPoint.track("form_submit", {
  formId: "login-form",
  success: true,
  duration: 1500,
});
```

- 页面访问追踪

```javascript
// 追踪页面访问
burialPoint.trackPV(pageData);

// 示例
burialPoint.trackPV({
  pageId: "home",
  referrer: document.referrer,
});
```

- 错误监控

```javascript
// 追踪页面访问
burialPoint.trackPV(pageData);

// 示例
burialPoint.trackPV({
  pageId: "home",
  referrer: document.referrer,
});
```

- 错误监控

```javascript
// 手动上报错误
burialPoint.trackError(error, extraData);

// 示例
burialPoint.trackError(new Error("自定义错误"), {
  context: "登录流程",
  userId: "user-123",
});
```

- 立即上报

```javascript
// 强制立即上报队列中的所有数据
await burialPoint.flush();
```

- 收集基础信息

```javascript
// 收集设备、网络、地理位置等基础信息
const baseInfo = await burialPoint.collectBaseInfo();
```

- 收集登录信息

```javascript
// 收集登录信息
burialPoint.collectLoginInfo({
  status: "success", // 登录状态：success, fail
  method: "password", // 登录方式
  userId: "user-123", // 用户ID
  duration: 1200, // 登录耗时(ms)
});
```

- 属性追踪（半自动埋点）

```javascript
// 启用属性追踪
burialPoint.enableAttributeTrack({
  eventTypes: ["click", "change"], // 要监听的事件类型
  attributeName: "data-track", // 用于标记需要追踪的元素的属性名
});

// 禁用属性追踪
burialPoint.disableAttributeTrack();
```

- 销毁实例

```javascript
// 销毁埋点实例，移除所有事件监听
burialPoint.destroy();
```

## 最佳实践

### 1. 在应用入口处初始化

建议在应用的入口文件中初始化埋点实例，这样可以确保整个应用生命周期内埋点服务的可用性。

```javascript
// 在React应用的App.jsx中
import BurialPointProvider from "./libs/burialPoint/src/components/BurialPointProvider";

function App() {
  return (
    <BurialPointProvider
      appId="your-app-id"
      reportUrl="https://your-api.com/collect"
    >
      {/* 应用内容 */}
    </BurialPointProvider>
  );
}
```

### 2. 使用合适的批量上报策略

根据应用的特性和用户行为频率，配置合适的批量上报策略可以减少网络请求并提高性能：

```javascript
const burialPoint = new BurialPoint({
  // ...其他配置
  report: {
    batchSize: 10, // 积累10条数据再上报
    batchWait: 2000, // 或等待2秒后上报
  },
});
```

### 3. 在关键用户行为处添加埋点

在用户的关键操作上添加埋点，如页面访问、按钮点击、表单提交等：

```javascript
// 登录按钮点击
// 登录按钮点击
track("login_click", { method: "password" });

// 登录成功
track("login_success", {
  userId: "user-123",
  method: "password",
  duration: 1200, // 登录耗时(ms)
});

// 支付完成
track("payment_complete", {
  orderId: "order-456",
  amount: 99.99,
  currency: "CNY",
  method: "wechat",
});
```

## 4.半自动埋点

对于简单的点击事件，可以通过属性追踪（半自动埋点）来实现：

```html
<button data-track="button_click" data-track-data='{"buttonId": "submit"}'>
  提交
</button>
```

## 5. 性能监控与错误监控

可以通过性能监控和错误监控来了解用户的使用情况和发现潜在问题：

```javascript
const burialPoint = new BurialPoint({
  // ...其他配置
  autoCollectError: true,
  autoMonitorPerformance: true,
});
```
