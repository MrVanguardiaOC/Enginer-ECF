"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Transformer = void 0;
const xml_js_1 = __importDefault(require("xml-js"));
/**
 * Convierte entre objetos JSON y XML con el formato que espera la DGII.
 */
class Transformer {
    /**
     * Convierte un objeto a XML con la declaración `<?xml version="1.0" encoding="utf-8"?>`.
     * Con `round` en true, los decimales se escriben con dos cifras (salvo `version`).
     */
    json2xml = (dataObject, round = false) => {
        const data = {};
        Object.assign(data, {
            _declaration: { _attributes: { version: '1.0', encoding: 'utf-8' } },
        });
        Object.assign(data, dataObject);
        return xml_js_1.default.js2xml(data, {
            compact: true,
            ignoreComment: true,
            spaces: 2,
            fullTagEmptyElement: true,
            textFn: function (val, label) {
                const omits = ['version'];
                if (/^\d+\.\d+$/.test(val) &&
                    round &&
                    !omits.includes(label.toLowerCase())) {
                    return parseFloat(val).toFixed(2);
                }
                return val;
            },
        });
    };
    /**
     * Convierte un XML a objeto compacto de xml-js.
     */
    xml2Json = (xml) => {
        try {
            return xml_js_1.default.xml2js(xml, {
                compact: true,
                ignoreComment: true,
                nativeType: false,
            });
        }
        catch (err) {
            throw new Error(`Error converting xml to json: ${err}`);
        }
    };
}
exports.Transformer = Transformer;
exports.default = Transformer;
//# sourceMappingURL=Transformer.js.map