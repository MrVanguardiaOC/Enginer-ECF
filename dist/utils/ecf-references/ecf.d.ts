export declare const ECF: {
    ECF: {
        Encabezado: {
            Version: string;
            IdDoc: {
                TipoeCF: string;
                eNCF: string;
                IndicadorNotaCredito: string;
                IndicadorEnvioDiferido: string;
                IndicadorMontoGravado: string;
                IndicadorServicioTodoIncluido: string;
                TipoIngresos: string;
                TipoPago: string;
                FechaLimitePago: string;
                FechaDesde: string;
                FechaHasta: string;
                TotalPaginas: string;
                FechaVencimientoSecuencia: string;
            };
            Emisor: {
                RNCEmisor: string;
                RazonSocialEmisor: string;
                NombreComercial: string;
                Sucursal: string;
                DireccionEmisor: string;
                Municipio: string;
                Provincia: string;
                TablaTelefonoEmisor: {
                    TelefonoEmisor: string[];
                };
                CorreoEmisor: string;
                WebSite: string;
                ActividadEconomica: string;
                CodigoVendedor: string;
                NumeroFacturaInterna: string;
                NumeroPedidoInterno: string;
                ZonaVenta: string;
                RutaVenta: string;
                InformacionAdicionalEmisor: string;
                FechaEmision: string;
            };
            Comprador: {
                RNCComprador: string;
                IdentificadorExtranjero: string;
                RazonSocialComprador: string;
                ContactoComprador: string;
                CorreoComprador: string;
                DireccionComprador: string;
                MunicipioComprador: string;
                ProvinciaComprador: string;
                FechaEntrega: string;
                ContactoEntrega: string;
                DireccionEntrega: string;
                TelefonoAdicional: string;
                FechaOrdenCompra: string;
                NumeroOrdenCompra: string;
                CodigoInternoComprador: string;
                ResponsablePago: string;
                InformacionAdicionalComprador: string;
            };
            InformacionesAdicionales: {
                FechaEmbarque: string;
                NumeroEmbarque: string;
                NumeroContenedor: string;
                NumeroReferencia: string;
                PesoBruto: string;
                PesoNeto: string;
                UnidadPesoBruto: string;
                UnidadPesoNeto: string;
                CantidadBulto: string;
                UnidadBulto: string;
                VolumenBulto: string;
                UnidadVolumen: string;
            };
            Transporte: {
                Conductor: string;
                DocumentoTransporte: string;
                Ficha: string;
                Placa: string;
                RutaTransporte: string;
                ZonaTransporte: string;
                NumeroAlbaran: string;
            };
            Totales: {
                MontoGravadoTotal: string;
                MontoGravadoI1: string;
                MontoGravadoI2: string;
                MontoGravadoI3: string;
                MontoExento: string;
                ITBIS1: string;
                ITBIS2: string;
                ITBIS3: string;
                TotalITBIS: string;
                TotalITBIS1: string;
                TotalITBIS2: string;
                TotalITBIS3: string;
                MontoImpuestoAdicional: string;
                ImpuestosAdicionales: {
                    ImpuestoAdicional: {
                        TipoImpuesto: string;
                        TasaImpuestoAdicional: string;
                        MontoImpuestoSelectivoConsumoEspecifico: string;
                        MontoImpuestoSelectivoConsumoAdvalorem: string;
                        OtrosImpuestosAdicionales: string;
                    }[];
                };
                MontoTotal: string;
                MontoNoFacturable: string;
                MontoPeriodo: string;
                SaldoAnterior: string;
                MontoAvancePago: string;
                ValorPagar: string;
                TotalITBISRetenido: string;
                TotalISRRetencion: string;
                TotalITBISPercepcion: string;
                TotalISRPercepcion: string;
            };
            OtraMoneda: {
                TipoMoneda: string;
                TipoCambio: string;
                MontoGravadoTotalOtraMoneda: string;
                MontoGravado1OtraMoneda: string;
                MontoGravado2OtraMoneda: string;
                MontoGravado3OtraMoneda: string;
                MontoExentoOtraMoneda: string;
                TotalITBISOtraMoneda: string;
                TotalITBIS1OtraMoneda: string;
                TotalITBIS2OtraMoneda: string;
                TotalITBIS3OtraMoneda: string;
                MontoImpuestoAdicionalOtraMoneda: string;
                ImpuestosAdicionalesOtraMoneda: {
                    ImpuestoAdicionalOtraMoneda: {
                        TipoImpuestoOtraMoneda: string;
                        TasaImpuestoAdicionalOtraMoneda: string;
                        MontoImpuestoSelectivoConsumoEspecificoOtraMoneda: string;
                        MontoImpuestoSelectivoConsumoAdvaloremOtraMoneda: string;
                        OtrosImpuestosAdicionalesOtraMoneda: string;
                    }[];
                };
                MontoTotalOtraMoneda: string;
            };
        };
        DetallesItems: {
            Item: {
                NumeroLinea: string;
                TablaCodigosItem: {
                    CodigosItem: {
                        TipoCodigo: string;
                        CodigoItem: string;
                    }[];
                };
                IndicadorFacturacion: string;
                Retencion: {
                    IndicadorAgenteRetencionoPercepcion: string;
                    MontoITBISRetenido: string;
                    MontoISRRetenido: string;
                };
                NombreItem: string;
                IndicadorBienoServicio: string;
                DescripcionItem: string;
                CantidadItem: string;
                UnidadMedida: string;
                CantidadReferencia: string;
                UnidadReferencia: string;
                TablaSubcantidad: {
                    SubcantidadItem: {
                        Subcantidad: string;
                        CodigoSubcantidad: string;
                    }[];
                };
                GradosAlcohol: string;
                PrecioUnitarioReferencia: string;
                FechaElaboracion: string;
                FechaVencimientoItem: string;
                Mineria: {
                    PesoNetoKilogramo: string;
                    PesoNetoMineria: string;
                    TipoAfiliacion: string;
                    Liquidacion: string;
                };
                PrecioUnitarioItem: string;
                DescuentoMonto: string;
                TablaSubDescuento: {
                    SubDescuento: {
                        TipoSubDescuento: string;
                        SubDescuentoPorcentaje: string;
                        MontoSubDescuento: string;
                    }[];
                };
                RecargoMonto: string;
                TablaSubRecargo: {
                    SubRecargo: {
                        TipoSubRecargo: string;
                        SubRecargoPorcentaje: string;
                        MontoSubRecargo: string;
                    }[];
                };
                TablaImpuestoAdicional: {
                    ImpuestoAdicional: {
                        TipoImpuesto: string;
                    }[];
                };
                OtraMonedaDetalle: {
                    PrecioOtraMoneda: string;
                    DescuentoOtraMoneda: string;
                    RecargoOtraMoneda: string;
                    MontoItemOtraMoneda: string;
                };
                MontoItem: string;
            }[];
        };
        Subtotales: {
            Subtotal: {
                NumeroSubTotal: string;
                DescripcionSubtotal: string;
                Orden: string;
                SubTotalMontoGravadoTotal: string;
                SubTotalMontoGravadoI1: string;
                SubTotalMontoGravadoI2: string;
                SubTotalMontoGravadoI3: string;
                SubTotaITBIS: string;
                SubTotaITBIS1: string;
                SubTotaITBIS2: string;
                SubTotaITBIS3: string;
                SubTotalImpuestoAdicional: string;
                SubTotalExento: string;
                MontoSubTotal: string;
                Lineas: string;
            }[];
        };
        DescuentosORecargos: {
            DescuentoORecargo: {
                NumeroLinea: string;
                TipoAjuste: string;
                IndicadorNorma1007: string;
                DescripcionDescuentooRecargo: string;
                TipoValor: string;
                ValorDescuentooRecargo: string;
                MontoDescuentooRecargo: string;
                MontoDescuentooRecargoOtraMoneda: string;
                IndicadorFacturacionDescuentooRecargo: string;
            }[];
        };
        Paginacion: {
            Pagina: {
                PaginaNo: string;
                NoLineaDesde: string;
                NoLineaHasta: string;
                SubtotalMontoGravadoPagina: string;
                SubtotalMontoGravado1Pagina: string;
                SubtotalMontoGravado2Pagina: string;
                SubtotalMontoGravado3Pagina: string;
                SubtotalExentoPagina: string;
                SubtotalItbisPagina: string;
                SubtotalItbis1Pagina: string;
                SubtotalItbis2Pagina: string;
                SubtotalItbis3Pagina: string;
                SubtotalImpuestoAdicionalPagina: string;
                SubtotalImpuestoAdicional: {
                    SubtotalImpuestoSelectivoConsumoEspecificoPagina: string;
                    SubtotalOtrosImpuesto: string;
                };
                MontoSubtotalPagina: string;
                SubtotalMontoNoFacturablePagina: string;
            }[];
        };
        InformacionReferencia: {
            NCFModificado: string;
            RNCOtroContribuyente: string;
            FechaNCFModificado: string;
            CodigoModificacion: string;
            RazonModificacion: string;
        };
        FechaHoraFirma: string;
    };
};
export default ECF;
