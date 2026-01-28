
class EventBus {
  constructor() {
    this.events = new Map();
  }

  /**
   * 注册事件监听
   * @param {string} type - 事件类型
   * @param {Object} options - 配置项
   * @param {Function} options.callback - 事件回调
   * @param {boolean} [options.once=false] - 是否只触发一次
   */
  on(type, { callback, once = false } = {}) {
    if (!type || typeof callback !== "function") return;

    if (!this.events.has(type)) {
      this.events.set(type, []);
    }

    this.events.get(type).push({ callback, once });
  }

  /**
   * 注册一次性事件监听
   * @param {string} type - 事件类型
   * @param {Function} callback - 事件回调
   */
  once(type, callback) {
    this.on(type, { callback, once: true });
  }

  /**
   * 移除事件监听
   * @param {string} type - 事件类型
   * @param {Function} callback - 事件回调
   */
  off(type, callback) {
    if (!type) return;

    if (!callback) {
      // 移除该类型的所有监听器
      this.events.delete(type);
      return;
    }

    const listeners = this.events.get(type);
    if (!listeners) return;

    // 移除指定的监听器
    const filteredListeners = listeners.filter(
      (listener) => listener.callback !== callback
    );
    if (filteredListeners.length > 0) {
      this.events.set(type, filteredListeners);
    } else {
      this.events.delete(type);
    }
  }

  /**
   * 触发事件
   * @param {string} type - 事件类型
   * @param {*} data - 事件数据
   */
  emit(type, data) {
    if (!type) return;

    const listeners = this.events.get(type);
    if (!listeners) return;

    // 执行回调并移除一次性监听器
    const remainingListeners = listeners.filter((listener) => {
      try {
        listener.callback(data);
      } catch (error) {
        console.error(`Error in event listener for ${type}:`, error);
      }
      return !listener.once;
    });

    if (remainingListeners.length > 0) {
      this.events.set(type, remainingListeners);
    } else {
      this.events.delete(type);
    }
  }

  /**
   * 清除所有事件监听
   */
  clear() {
    this.events.clear();
  }

  /**
   * 添加事件监听（与 on 方法功能相同，为了兼容性而添加）
   * @param {Object} options - 配置项
   * @param {string} options.type - 事件类型
   * @param {Function} options.callback - 事件回调
   */
  addEvent({ type, callback }) {
    this.on(type, { callback });
  }
}

// 导出单例
export const eventBus = new EventBus();
