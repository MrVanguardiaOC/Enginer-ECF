"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildXmlMultipart = exports.ENDPOINTS_SENDER_RECEIVER = exports.ENDPOINTS = exports.RestApi = void 0;
__exportStar(require("./restClient"), exports);
__exportStar(require("./DgiiApiError"), exports);
__exportStar(require("./retry"), exports);
__exportStar(require("./logger"), exports);
const RestApi_1 = __importDefault(require("./RestApi"));
exports.RestApi = RestApi_1.default;
var RestApi_2 = require("./RestApi");
Object.defineProperty(exports, "ENDPOINTS", { enumerable: true, get: function () { return RestApi_2.ENDPOINTS; } });
Object.defineProperty(exports, "ENDPOINTS_SENDER_RECEIVER", { enumerable: true, get: function () { return RestApi_2.ENDPOINTS_SENDER_RECEIVER; } });
Object.defineProperty(exports, "buildXmlMultipart", { enumerable: true, get: function () { return RestApi_2.buildXmlMultipart; } });
__exportStar(require("./types"), exports);
//# sourceMappingURL=index.js.map