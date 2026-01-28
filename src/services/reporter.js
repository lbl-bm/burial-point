import { eventBus } from '../core/eventBus';
import { DEFAULT_CONFIG } from '../common/constants';
import axios from 'axios';

export class Reporter {
  constructor(config = {}) {
    this.config = {
      url: '/api/burial/report', // 上报地址
      batchSize: 10,
      batchWait: 1000,
      retryTimes: 3,
      retryDelay: 10000,
      ...config,
    };
    this.queue = [];
    this.timer = null;
    this.sending = false;
  }

  // 添加数据到队列
  add(data) {
    if (!data) return;
    
    this.queue.push(data);
    
    // 如果队列长度达到批量发送阈值，立即发送
    if (this.queue.length >= this.config.batchSize) {
      this.flush();
      return;
    }
    
    // 否则设置定时器，延迟发送
    if (!this.timer) {
      this.timer = setTimeout(() => {
        this.flush();
      }, this.config.batchWait);
    }
  }

  // 立即发送队列中的所有数据
  async flush() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    
    if (this.sending || this.queue.length === 0) {
      return;
    }
    
    const dataToSend = [...this.queue];
    this.queue = [];
    
    try {
      this.sending = true;
      await this.send(dataToSend);
    } catch (error) {
      console.error('Failed to send data:', error);
      // 发送失败时，将数据重新加入队列
      this.queue = [...dataToSend, ...this.queue];
    } finally {
      this.sending = false;
      
      // 如果队列中还有数据，继续发送
      if (this.queue.length > 0) {
        this.flush();
      }
    }
  }

  // 发送数据
  async send(data, retryCount = 0) {
    try {
      const response = await axios.post(this.config.url, {
        data,
        timestamp: new Date().toISOString(),
      });
      
      return response.data;
    } catch (error) {
      // 如果还有重试次数，则重试
      if (retryCount < this.config.retryTimes) {
        await new Promise(resolve => 
          setTimeout(resolve, this.config.retryDelay * (retryCount + 1))
        );
        return this.send(data, retryCount + 1);
      }
      
      throw error;
    }
  }

  // 清空队列
  clear() {
    this.queue = [];
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}