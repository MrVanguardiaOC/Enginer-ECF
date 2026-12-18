import convert from 'xml-js';

/**
 * Convierte entre objetos JSON y XML con el formato que espera la DGII.
 */
export class Transformer {
  /**
   * Convierte un objeto a XML con la declaración `<?xml version="1.0" encoding="utf-8"?>`.
   * Con `round` en true, los decimales se escriben con dos cifras (salvo `version`).
   */
  json2xml = (dataObject: object, round: boolean = false) => {
    const data = {};
    Object.assign(data, {
      _declaration: { _attributes: { version: '1.0', encoding: 'utf-8' } },
    });
    Object.assign(data, dataObject);
    return convert.js2xml(data, {
      compact: true,
      ignoreComment: true,
      spaces: 2,
      fullTagEmptyElement: true,
      textFn: function (val, label) {
        const omits = ['version'];
        if (
          /^\d+\.\d+$/.test(val) &&
          round &&
          !omits.includes(label.toLowerCase())
        ) {
          return parseFloat(val).toFixed(2);
        }
        return val;
      },
    });
  };
  /**
   * Convierte un XML a objeto compacto de xml-js.
   */
  xml2Json = <T>(xml: string) => {
    try {
      return convert.xml2js(xml, {
        compact: true,
        ignoreComment: true,
        nativeType: false,
      }) as T;
    } catch (err) {
      throw new Error(`Error converting xml to json: ${err}`);
    }
  };
}

export default Transformer;
