// 存储服务
import cookies from 'browser-cookies';

// 本地存储
export class LocalStorage {
  constructor(prefix = '') {
    this.prefix = prefix;
  }

  // 获取带前缀的键名
  getKey(key) {
    return `${this.prefix}${key}`;
  }

  // 设置数据
  set(key, value) {
    try {
      const prefixedKey = this.getKey(key);
      const serializedValue = JSON.stringify(value);
      localStorage.setItem(prefixedKey, serializedValue);
      return true;
    } catch (error) {
      console.error('LocalStorage set error:', error);
      return false;
    }
  }

  // 获取数据
  get(key) {
    try {
      const prefixedKey = this.getKey(key);
      const value = localStorage.getItem(prefixedKey);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      console.error('LocalStorage get error:', error);
      return null;
    }
  }

  // 移除数据
  remove(key) {
    try {
      const prefixedKey = this.getKey(key);
      localStorage.removeItem(prefixedKey);
      return true;
    } catch (error) {
      console.error('LocalStorage remove error:', error);
      return false;
    }
  }

  // 清空所有带前缀的数据
  clear() {
    try {
      Object.keys(localStorage).forEach(key => {
        if (key.startsWith(this.prefix)) {
          localStorage.removeItem(key);
        }
      });
      return true;
    } catch (error) {
      console.error('LocalStorage clear error:', error);
      return false;
    }
  }
}

// 会话存储
export class SessionStorage {
  constructor(prefix = '') {
    this.prefix = prefix;
  }

  // 获取带前缀的键名
  getKey(key) {
    return `${this.prefix}${key}`;
  }

  // 设置数据
  set(key, value) {
    try {
      const prefixedKey = this.getKey(key);
      const serializedValue = JSON.stringify(value);
      sessionStorage.setItem(prefixedKey, serializedValue);
      return true;
    } catch (error) {
      console.error('SessionStorage set error:', error);
      return false;
    }
  }

  // 获取数据
  get(key) {
    try {
      const prefixedKey = this.getKey(key);
      const value = sessionStorage.getItem(prefixedKey);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      console.error('SessionStorage get error:', error);
      return null;
    }
  }

  // 移除数据
  remove(key) {
    try {
      const prefixedKey = this.getKey(key);
      sessionStorage.removeItem(prefixedKey);
      return true;
    } catch (error) {
      console.error('SessionStorage remove error:', error);
      return false;
    }
  }

  // 清空所有带前缀的数据
  clear() {
    try {
      Object.keys(sessionStorage).forEach(key => {
        if (key.startsWith(this.prefix)) {
          sessionStorage.removeItem(key);
        }
      });
      return true;
    } catch (error) {
      console.error('SessionStorage clear error:', error);
      return false;
    }
  }
}

// Cookie存储
export class CookieStorage {
  constructor(prefix = '', domain = null, secure = false) {
    this.prefix = prefix;
    this.domain = domain;
    this.secure = secure;
  }

  // 获取带前缀的键名
  getKey(key) {
    return `${this.prefix}${key}`;
  }

  // 设置数据
  set(key, value, options = {}) {
    try {
      const prefixedKey = this.getKey(key);
      const serializedValue = JSON.stringify(value);
      
      const cookieOptions = {
        domain: this.domain,
        secure: this.secure,
        ...options,
      };
      
      cookies.set(prefixedKey, serializedValue, cookieOptions);
      return true;
    } catch (error) {
      console.error('CookieStorage set error:', error);
      return false;
    }
  }

  // 获取数据
  get(key) {
    try {
      const prefixedKey = this.getKey(key);
      const value = cookies.get(prefixedKey);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      console.error('CookieStorage get error:', error);
      return null;
    }
  }

  // 移除数据
  remove(key) {
    try {
      const prefixedKey = this.getKey(key);
      cookies.erase(prefixedKey, {
        domain: this.domain,
      });
      return true;
    } catch (error) {
      console.error('CookieStorage remove error:', error);
      return false;
    }
  }
}

// 存储工厂函数
export function createStorage(config = {}) {
  const { type = 'local', prefix = '', domain, secure } = config;
  
  switch (type) {
    case 'session':
      return new SessionStorage(prefix);
    case 'cookie':
      return new CookieStorage(prefix, domain, secure);
    default:
      return new LocalStorage(prefix);
  }
}