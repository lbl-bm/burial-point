// SDK基本配置
import { SDK_VERSION, SDK_NAME, DEFAULT_CONFIG as DefaultConfigFromConstants } from "./constants";

// 使用从constants.js导入的默认配置
export const DEFAULT_CONFIG = DefaultConfigFromConstants;

// SDK信息
export const SDK_INFO = {
  version: SDK_VERSION,
  name: SDK_NAME,
};