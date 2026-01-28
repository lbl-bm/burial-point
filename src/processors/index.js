import { DEFAULT_CONFIG } from '../common/constants';
import { sendData } from '../core/sendData';
import { throttle, debounce } from "../utils/performance";

// 基础数据处理器
export class BaseProcessor {
  constructor(config = {}) {
    this.config = {
      throttleWait: 1000,
      debounceWait: 1000,
      ...config,
    };
  }

  // 数据过滤
  filter(data) {
    return data;
  }

  // 数据转换
  transform(data) {
    return {
      ...data,
      processedAt: new Date().toISOString(),
    };
  }

  // 数据格式化
  format(data) {
    return JSON.stringify(data);
  }

  // 处理流程优化
  process(data) {
    const filtered = this.filter(data);
    if (!filtered) return null;
    return this.transform(filtered);
  }
}

// 用户行为数据处理器
export class BehaviorProcessor extends BaseProcessor {
  constructor(config) {
    super(config);
    this.processThrottled = throttle(
      this.process.bind(this),
      this.config.throttleWait
    );
    this.processDebounced = debounce(
      this.process.bind(this),
      this.config.debounceWait
    );
  }

  filter(data) {
    // 过滤掉不需要的事件
    if (!data || !data.type || !data.target) {
      return null;
    }
    return data;
  }

  transform(data) {
    if (!data) return null;
    return {
      ...super.transform(data),
      eventType: data.type,
      elementInfo: {
        tag: data.target.tagName,
        class: data.target.className,
        id: data.target.id,
      },
      pageInfo: {
        url: data.page.url,
        title: data.page.title,
      },
    };
  }
}

// 性能数据处理器
export class PerformanceProcessor extends BaseProcessor {
  transform(data) {
    return {
      ...super.transform(data),
      metrics: {
        loadTime: data.loadTime,
        domReadyTime: data.domReadyTime,
        firstPaintTime: data.firstPaintTime,
      },
    };
  }
}

// 错误数据处理器
export class ErrorProcessor extends BaseProcessor {
  filter(data) {
    if (!data || !data.error) {
      return null;
    }
    return data;
  }

  transform(data) {
    if (!data) return null;
    return {
      ...super.transform(data),
      errorType: data.error.name,
      errorMessage: data.error.message,
      errorStack: data.error.stack,
      browserInfo: data.browserInfo,
    };
  }
}
