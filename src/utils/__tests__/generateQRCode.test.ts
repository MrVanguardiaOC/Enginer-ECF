import { generateFcQRCodeURL, generateEcfQRCodeURL } from '../generateQRCode';
import { ENVIRONMENT } from '../../networking';

describe('generateQRCode', () => {
  describe('generateFcQRCodeURL', () => {
    /**
     * Funcionamiento básico de generateFcQRCodeURL
     */
    it('should generate correct FC QR URL with basic parameters', () => {
      const url = generateFcQRCodeURL(
        '130862346',
        'E310004567002',
        180000.0,
        'BucMq7',
        ENVIRONMENT.DEV
      );

      expect(url).toBe(
        'https://fc.dgii.gov.do/testecf/consultatimbrefc?rncemisor=130862346&encf=E310004567002&montototal=180000&codigoseguridad=BucMq7'
      );
    });

    /**
     * Codificación de caracteres especiales en codigoseguridad
     * Corrige el problema de que encodeURI() no codifica los caracteres reservados
     */
    it('should properly encode plus sign (+) in codigoseguridad', () => {
      const url = generateFcQRCodeURL(
        '130862346',
        'E310004567002',
        180000.0,
        'Buc+Mq7', // Tiene un signo de más
        ENVIRONMENT.DEV
      );

      expect(url).toBe(
        'https://fc.dgii.gov.do/testecf/consultatimbrefc?rncemisor=130862346&encf=E310004567002&montototal=180000&codigoseguridad=Buc%2BMq7'
      );
      expect(url).toContain('codigoseguridad=Buc%2BMq7');
      expect(url).not.toContain('codigoseguridad=Buc+Mq7');
    });

    /**
     * Codificación del signo de interrogación (?) en codigoseguridad
     */
    it('should properly encode question mark (?) in codigoseguridad', () => {
      const url = generateFcQRCodeURL(
        '130862346',
        'E310004567002',
        180000.0,
        'Buc?Mq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=Buc%3FMq7');
      expect(url).not.toContain('codigoseguridad=Buc?Mq7');
    });

    /**
     * Codificación de la barra (/) en codigoseguridad
     */
    it('should properly encode forward slash (/) in codigoseguridad', () => {
      const url = generateFcQRCodeURL(
        '130862346',
        'E310004567002',
        180000.0,
        'Buc/Mq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=Buc%2FMq7');
      expect(url).not.toContain('codigoseguridad=Buc/Mq7');
    });

    /**
     * Codificación de los dos puntos (:) en codigoseguridad
     */
    it('should properly encode colon (:) in codigoseguridad', () => {
      const url = generateFcQRCodeURL(
        '130862346',
        'E310004567002',
        180000.0,
        'Buc:Mq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=Buc%3AMq7');
      expect(url).not.toContain('codigoseguridad=Buc:Mq7');
    });

    /**
     * Codificación de la arroba (@) en codigoseguridad
     */
    it('should properly encode at symbol (@) in codigoseguridad', () => {
      const url = generateFcQRCodeURL(
        '130862346',
        'E310004567002',
        180000.0,
        'Buc@Mq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=Buc%40Mq7');
      expect(url).not.toContain('codigoseguridad=Buc@Mq7');
    });

    /**
     * Codificación del ampersand (&) en codigoseguridad
     */
    it('should properly encode ampersand (&) in codigoseguridad', () => {
      const url = generateFcQRCodeURL(
        '130862346',
        'E310004567002',
        180000.0,
        'Buc&Mq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=Buc%26Mq7');
      expect(url).not.toContain('codigoseguridad=Buc&Mq7');
    });

    /**
     * Codificación del signo igual (=) en codigoseguridad
     */
    it('should properly encode equals sign (=) in codigoseguridad', () => {
      const url = generateFcQRCodeURL(
        '130862346',
        'E310004567002',
        180000.0,
        'Buc=Mq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=Buc%3DMq7');
      expect(url).not.toContain('codigoseguridad=Buc=Mq7');
    });

    /**
     * Codificación de la almohadilla (#) en codigoseguridad
     */
    it('should properly encode hash symbol (#) in codigoseguridad', () => {
      const url = generateFcQRCodeURL(
        '130862346',
        'E310004567002',
        180000.0,
        'Buc#Mq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=Buc%23Mq7');
      expect(url).not.toContain('codigoseguridad=Buc#Mq7');
    });

    /**
     * Codificación de varios caracteres especiales en codigoseguridad
     */
    it('should properly encode multiple special characters in codigoseguridad', () => {
      const url = generateFcQRCodeURL(
        '130862346',
        'E310004567002',
        180000.0,
        'B+u?c/M:q@7&=#',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=B%2Bu%3Fc%2FM%3Aq%407%26%3D%23');
    });

    /**
     * Codificación de caracteres especiales en otros parámetros
     */
    it('should properly encode special characters in rncemisor', () => {
      const url = generateFcQRCodeURL(
        '130862346+test',
        'E310004567002',
        180000.0,
        'BucMq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('rncemisor=130862346%2Btest');
    });

    it('should properly encode special characters in encf', () => {
      const url = generateFcQRCodeURL(
        '130862346',
        'E310004567002+test',
        180000.0,
        'BucMq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('encf=E310004567002%2Btest');
    });

    /**
     * Ambientes distintos
     */
    it('should generate correct URL for CERT environment', () => {
      const url = generateFcQRCodeURL(
        '130862346',
        'E310004567002',
        180000.0,
        'BucMq7',
        ENVIRONMENT.CERT
      );

      expect(url).toBe(
        'https://fc.dgii.gov.do/certecf/consultatimbrefc?rncemisor=130862346&encf=E310004567002&montototal=180000&codigoseguridad=BucMq7'
      );
    });

    it('should generate correct URL for PROD environment', () => {
      const url = generateFcQRCodeURL(
        '130862346',
        'E310004567002',
        180000.0,
        'BucMq7',
        ENVIRONMENT.PROD
      );

      expect(url).toBe(
        'https://fc.dgii.gov.do/ecf/consultatimbrefc?rncemisor=130862346&encf=E310004567002&montototal=180000&codigoseguridad=BucMq7'
      );
    });

    /**
     * Casos límite
     */
    it('should handle empty codigoseguridad', () => {
      const url = generateFcQRCodeURL(
        '130862346',
        'E310004567002',
        180000.0,
        '',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=');
    });

    it('should handle zero montototal', () => {
      const url = generateFcQRCodeURL(
        '130862346',
        'E310004567002',
        0,
        'BucMq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('montototal=0');
    });

    it('should handle decimal montototal', () => {
      const url = generateFcQRCodeURL(
        '130862346',
        'E310004567002',
        180000.5,
        'BucMq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('montototal=180000.5');
    });
  });

  describe('generateEcfQRCodeURL', () => {
    /**
     * Funcionamiento básico de generateEcfQRCodeURL
     */
    it('should generate correct ECF QR URL with basic parameters', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E310004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'BucMq7',
        ENVIRONMENT.DEV
      );

      expect(url).toBe(
        'https://ecf.dgii.gov.do/testecf/consultatimbre?rncemisor=130862346&RncComprador=111111&encf=E310004567002&fechaemision=13-11-2022&montototal=180000.00&fechafirma=14-11-2023%2003%3A05%3A27&codigoseguridad=BucMq7'
      );
    });

    /**
     * Codificación de caracteres especiales en codigoseguridad
     */
    it('should properly encode plus sign (+) in codigoseguridad', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E310004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'Buc+Mq7', // Tiene un signo de más
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=Buc%2BMq7');
      expect(url).not.toContain('codigoseguridad=Buc+Mq7');
    });

    /**
     * Codificación de todos los caracteres especiales en codigoseguridad
     */
    it('should properly encode question mark (?) in codigoseguridad', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E310004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'Buc?Mq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=Buc%3FMq7');
    });

    it('should properly encode forward slash (/) in codigoseguridad', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E310004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'Buc/Mq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=Buc%2FMq7');
    });

    it('should properly encode colon (:) in codigoseguridad', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E310004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'Buc:Mq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=Buc%3AMq7');
    });

    it('should properly encode at symbol (@) in codigoseguridad', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E310004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'Buc@Mq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=Buc%40Mq7');
    });

    it('should properly encode ampersand (&) in codigoseguridad', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E310004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'Buc&Mq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=Buc%26Mq7');
    });

    it('should properly encode equals sign (=) in codigoseguridad', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E310004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'Buc=Mq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=Buc%3DMq7');
    });

    it('should properly encode hash symbol (#) in codigoseguridad', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E310004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'Buc#Mq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=Buc%23Mq7');
    });

    /**
     * Codificación de varios caracteres especiales
     */
    it('should properly encode multiple special characters in codigoseguridad', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E310004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'B+u?c/M:q@7&=#',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=B%2Bu%3Fc%2FM%3Aq%407%26%3D%23');
    });

    /**
     * RncComprador no va en los tipos E43 y E47
     */
    it('should exclude RncComprador for E43 type', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E430004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'BucMq7',
        ENVIRONMENT.DEV
      );

      expect(url).not.toContain('RncComprador=111111');
      expect(url).toBe(
        'https://ecf.dgii.gov.do/testecf/consultatimbre?rncemisor=130862346&encf=E430004567002&fechaemision=13-11-2022&montototal=180000.00&fechafirma=14-11-2023%2003%3A05%3A27&codigoseguridad=BucMq7'
      );
    });

    it('should exclude RncComprador for E47 type', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E470004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'BucMq7',
        ENVIRONMENT.DEV
      );

      expect(url).not.toContain('RncComprador=111111');
      expect(url).toBe(
        'https://ecf.dgii.gov.do/testecf/consultatimbre?rncemisor=130862346&encf=E470004567002&fechaemision=13-11-2022&montototal=180000.00&fechafirma=14-11-2023%2003%3A05%3A27&codigoseguridad=BucMq7'
      );
    });

    it('should exclude RncComprador for e43 type (lowercase)', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'e430004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'BucMq7',
        ENVIRONMENT.DEV
      );

      expect(url).not.toContain('RncComprador=111111');
    });

    it('should exclude RncComprador for e47 type (lowercase)', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'e470004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'BucMq7',
        ENVIRONMENT.DEV
      );

      expect(url).not.toContain('RncComprador=111111');
    });

    /**
     * RncComprador vacío
     */
    it('should exclude RncComprador when empty', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '',
        'E310004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'BucMq7',
        ENVIRONMENT.DEV
      );

      expect(url).not.toContain('RncComprador=');
      expect(url).toBe(
        'https://ecf.dgii.gov.do/testecf/consultatimbre?rncemisor=130862346&encf=E310004567002&fechaemision=13-11-2022&montototal=180000.00&fechafirma=14-11-2023%2003%3A05%3A27&codigoseguridad=BucMq7'
      );
    });

    /**
     * Codificación de caracteres especiales en las fechas
     */
    it('should properly encode spaces and colons in fechafirma', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E310004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'BucMq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('fechafirma=14-11-2023%2003%3A05%3A27');
    });

    /**
     * Ambientes distintos
     */
    it('should generate correct URL for CERT environment', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E310004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'BucMq7',
        ENVIRONMENT.CERT
      );

      expect(url).toBe(
        'https://ecf.dgii.gov.do/certecf/consultatimbre?rncemisor=130862346&RncComprador=111111&encf=E310004567002&fechaemision=13-11-2022&montototal=180000.00&fechafirma=14-11-2023%2003%3A05%3A27&codigoseguridad=BucMq7'
      );
    });

    it('should generate correct URL for PROD environment', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E310004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'BucMq7',
        ENVIRONMENT.PROD
      );

      expect(url).toBe(
        'https://ecf.dgii.gov.do/ecf/consultatimbre?rncemisor=130862346&RncComprador=111111&encf=E310004567002&fechaemision=13-11-2022&montototal=180000.00&fechafirma=14-11-2023%2003%3A05%3A27&codigoseguridad=BucMq7'
      );
    });

    /**
     * Casos límite
     */
    it('should handle empty codigoseguridad', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E310004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        '',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('codigoseguridad=');
    });

    it('should handle zero montototal', () => {
      const url = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E310004567002',
        '0.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'BucMq7',
        ENVIRONMENT.DEV
      );

      expect(url).toContain('montototal=0.00');
    });
  });

  /**
   * Casos que muestran el problema reportado:
   * encodeURI() no codifica los caracteres reservados que tienen significado en una URL
   */
  describe('Encoding Issue Regression Tests', () => {
    it('should demonstrate the difference between encodeURI and encodeURIComponent for plus sign', () => {
      const testString = 'test+code';

      // Así fallaría si se usara encodeURI
      const encodedWithEncodeURI = encodeURI(testString);
      expect(encodedWithEncodeURI).toBe('test+code'); // el signo de más NO se codifica

      // Así es lo correcto, con encodeURIComponent
      const encodedWithEncodeURIComponent = encodeURIComponent(testString);
      expect(encodedWithEncodeURIComponent).toBe('test%2Bcode'); // el signo de más SÍ se codifica
    });

    it('should demonstrate that our functions use encodeURIComponent correctly', () => {
      // Revisa que la función codifique el signo de más
      const urlWithPlus = generateFcQRCodeURL(
        '130862346',
        'E310004567002',
        180000.0,
        'test+code',
        ENVIRONMENT.DEV
      );

      // Revisa que el signo de más quede como %2B
      expect(urlWithPlus).toContain('codigoseguridad=test%2Bcode');

      // Revisa que no quede el signo de más sin codificar
      expect(urlWithPlus).not.toContain('codigoseguridad=test+code');
    });

    it('should prevent server from interpreting plus as space in codigoseguridad', () => {
      // Si una URL tiene un signo de más sin codificar, el servidor lo lee como espacio
      // La codificación lo evita convirtiendo + en %2B

      const urlWithPlus = generateEcfQRCodeURL(
        '130862346',
        '111111',
        'E310004567002',
        '180000.00',
        '13-11-2022',
        '14-11-2023 03:05:27',
        'ABC+123+XYZ',
        ENVIRONMENT.DEV
      );

      // Los signos de más deben quedar como %2B para que el servidor no los malinterprete
      expect(urlWithPlus).toContain('codigoseguridad=ABC%2B123%2BXYZ');
      expect(urlWithPlus).not.toContain('codigoseguridad=ABC+123+XYZ');
    });
  });
});
