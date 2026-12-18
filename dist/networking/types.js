"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StatusOperation = exports.CustomTrackStatusEnum = exports.TrackStatusEnum = exports.Operation = exports.Opperation = void 0;
var Opperation;
(function (Opperation) {
    Opperation[Opperation["VOID_DOCUMENT"] = 0] = "VOID_DOCUMENT";
    Opperation[Opperation["COMMERCIAL_APPROVAL"] = 1] = "COMMERCIAL_APPROVAL";
})(Opperation || (exports.Opperation = Opperation = {}));
/** Alias bien escrito de `Opperation`. */
exports.Operation = Opperation;
var TrackStatusEnum;
(function (TrackStatusEnum) {
    TrackStatusEnum["NOT_FOUND"] = "No encontrado";
    TrackStatusEnum["ACCEPTED"] = "Aceptado";
    TrackStatusEnum["REJECTED"] = "Rechazado";
    TrackStatusEnum["IN_PROCESS"] = "En Proceso";
    TrackStatusEnum["CONDITIONAL_ACCEPTED"] = "Aceptado Condicional";
})(TrackStatusEnum || (exports.TrackStatusEnum = TrackStatusEnum = {}));
var CustomTrackStatusEnum;
(function (CustomTrackStatusEnum) {
    CustomTrackStatusEnum["IN_QUEUE"] = "En Cola";
    CustomTrackStatusEnum["SENT_TO_DGII"] = "Enviado a la DGII";
    CustomTrackStatusEnum["ERROR"] = "Error";
})(CustomTrackStatusEnum || (exports.CustomTrackStatusEnum = CustomTrackStatusEnum = {}));
var StatusOperation;
(function (StatusOperation) {
    StatusOperation[StatusOperation["SERVICES_STATUS"] = 0] = "SERVICES_STATUS";
    StatusOperation[StatusOperation["SERVICE_MAINTENANCE_WINDOW"] = 1] = "SERVICE_MAINTENANCE_WINDOW";
    StatusOperation[StatusOperation["SERVICE_VERIFICATION"] = 2] = "SERVICE_VERIFICATION";
})(StatusOperation || (exports.StatusOperation = StatusOperation = {}));
//# sourceMappingURL=types.js.map