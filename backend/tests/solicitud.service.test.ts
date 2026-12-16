import { SolicitudService, CrearSolicitudInput } from '../src/services/solicitudes.service';
import { SolicitudRepository } from '../src/repositories/solicitudes.repository';
import { BitacoraRepository } from '../src/repositories/bitacora.repository';
import { correosService } from '../src/services/correos.service';
import { ValidationError, NotFoundError, ConflictError } from '../src/errors/domain.errors';

// ===== Mocks de dependencias =====
jest.mock('../src/repositories/solicitudes.repository', () => ({
  SolicitudRepository: {
    crear: jest.fn(),
    listar: jest.fn(),
    obtenerPorId: jest.fn(),
    actualizarEstadoCorreo: jest.fn(),
  },
}));

jest.mock('../src/repositories/bitacora.repository', () => ({
  BitacoraRepository: {
    registrar: jest.fn(),
    obtenerPorSolicitudId: jest.fn(),
  },
}));

jest.mock('../src/services/correos.service', () => ({
  correosService: {
    enviarSolicitud: jest.fn(),
    reintentar: jest.fn(),
  },
}));

const mockSolicitudRepo = SolicitudRepository as jest.Mocked<typeof SolicitudRepository>;
const mockBitacoraRepo = BitacoraRepository as jest.Mocked<typeof BitacoraRepository>;
const mockCorreos = correosService as jest.Mocked<typeof correosService>;

// ===== Datos de prueba =====
const inputValido: CrearSolicitudInput = {
  nombre: 'Ana Pérez',
  correo: 'ana@ejemplo.com',
  asunto: 'Consulta importante',
  mensaje: 'Hola, quisiera información sobre el servicio.',
};

const solicitudCreada = {
  id: 1,
  ...inputValido,
  estado_correo: 'PENDIENTE' as const,
  creado_en: new Date('2026-01-01T00:00:00Z'),
};

const solicitudEnviada = { ...solicitudCreada, estado_correo: 'ENVIADO' as const };
const solicitudError = { ...solicitudCreada, estado_correo: 'ERROR' as const };

const envioOk = {
  ok: true,
  codigoHttp: 200,
  respuesta: { messageId: 'abc-123' },
};
const envioError = {
  ok: false,
  codigoHttp: 500,
  respuesta: { error: 'La API de correos respondió con HTTP 500' },
  error: 'HTTP 500',
};

describe('SolicitudService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => { });
    jest.spyOn(console, 'warn').mockImplementation(() => { });

    mockSolicitudRepo.crear.mockResolvedValue(solicitudCreada);
    mockSolicitudRepo.actualizarEstadoCorreo.mockImplementation(async (_id, estado) => ({
      ...solicitudCreada,
      estado_correo: estado,
    }));
    mockBitacoraRepo.registrar.mockResolvedValue({
      id: 1,
      solicitud_id: 1,
      respuesta_api: null,
      codigo_http: 200,
      fecha_envio: new Date(),
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // ==================================================
  // crearSolicitud
  // ==================================================
  describe('crearSolicitud', () => {
    it('envío exitoso: crea PENDIENTE, envía, actualiza a ENVIADO y registra bitácora', async () => {
      mockSolicitudRepo.obtenerPorId.mockResolvedValue(solicitudEnviada);
      mockCorreos.enviarSolicitud.mockResolvedValue(envioOk);

      const resultado = await SolicitudService.crearSolicitud(inputValido);

      // 1. Insertó como PENDIENTE
      expect(mockSolicitudRepo.crear).toHaveBeenCalledWith(inputValido);
      // 2. Envió el correo con los datos de la solicitud
      expect(mockCorreos.enviarSolicitud).toHaveBeenCalledWith({
        id: 1,
        nombre: inputValido.nombre,
        correo: inputValido.correo,
        asunto: inputValido.asunto,
        mensaje: inputValido.mensaje,
      });
      // 3. Actualizó estado a ENVIADO
      expect(mockSolicitudRepo.actualizarEstadoCorreo).toHaveBeenCalledWith(1, 'ENVIADO');
      // 4. Registró la respuesta en bitácora
      expect(mockBitacoraRepo.registrar).toHaveBeenCalledWith({
        solicitudId: 1,
        respuestaApi: envioOk.respuesta,
        codigoHttp: 200,
      });
      // 5. Devuelve la solicitud con estado final
      expect(resultado.estado_correo).toBe('ENVIADO');
    });

    it('fallo del correo (500): actualiza a ERROR, registra bitácora y NO pierde la solicitud', async () => {
      mockSolicitudRepo.obtenerPorId.mockResolvedValue(solicitudError);
      mockCorreos.enviarSolicitud.mockResolvedValue(envioError);

      const resultado = await SolicitudService.crearSolicitud(inputValido);

      // La solicitud se insertó igual
      expect(mockSolicitudRepo.crear).toHaveBeenCalledTimes(1);
      // Estado ERROR
      expect(mockSolicitudRepo.actualizarEstadoCorreo).toHaveBeenCalledWith(1, 'ERROR');
      // Bitácora registrada SIEMPRE, incluso en fallo
      expect(mockBitacoraRepo.registrar).toHaveBeenCalledWith({
        solicitudId: 1,
        respuestaApi: envioError.respuesta,
        codigoHttp: 500,
      });
      expect(resultado.estado_correo).toBe('ERROR');
    });

    it('fallo de red (codigoHttp null): también guarda ERROR y bitácora', async () => {
      const envioRed = {
        ok: false,
        codigoHttp: null,
        respuesta: { error: 'Error de red: ENOTFOUND' },
        error: 'Error de red: ENOTFOUND',
      };
      mockSolicitudRepo.obtenerPorId.mockResolvedValue(solicitudError);
      mockCorreos.enviarSolicitud.mockResolvedValue(envioRed);

      const resultado = await SolicitudService.crearSolicitud(inputValido);

      expect(mockSolicitudRepo.actualizarEstadoCorreo).toHaveBeenCalledWith(1, 'ERROR');
      expect(mockBitacoraRepo.registrar).toHaveBeenCalledWith({
        solicitudId: 1,
        respuestaApi: envioRed.respuesta,
        codigoHttp: null,
      });
      expect(resultado.estado_correo).toBe('ERROR');
    });

    it('nombre demasiado corto (<2): lanza ValidationError con detalles y NO inserta', async () => {
      const invalido = { ...inputValido, nombre: 'A' };

      await expect(SolicitudService.crearSolicitud(invalido)).rejects.toThrow(ValidationError);
      await expect(SolicitudService.crearSolicitud(invalido)).rejects.toMatchObject({
        statusCode: 400,
        detalles: expect.arrayContaining([
          expect.objectContaining({ campo: 'nombre' }),
        ]),
      });
      expect(mockSolicitudRepo.crear).not.toHaveBeenCalled();
    });

    it('correo inválido: lanza ValidationError y no llama al servicio de correo', async () => {
      const invalido = { ...inputValido, correo: 'no-es-un-correo' };

      await expect(SolicitudService.crearSolicitud(invalido)).rejects.toThrow(ValidationError);
      expect(mockSolicitudRepo.crear).not.toHaveBeenCalled();
      expect(mockCorreos.enviarSolicitud).not.toHaveBeenCalled();
    });

    it('asunto <3 y mensaje <5: ValidationError reporta ambos campos', async () => {
      const invalido = { ...inputValido, asunto: 'ab', mensaje: 'hola' };

      await expect(SolicitudService.crearSolicitud(invalido)).rejects.toMatchObject({
        statusCode: 400,
        detalles: expect.arrayContaining([
          expect.objectContaining({ campo: 'asunto' }),
          expect.objectContaining({ campo: 'mensaje' }),
        ]),
      });
    });

    it('mensaje >2000 caracteres: ValidationError', async () => {
      const invalido = { ...inputValido, mensaje: 'x'.repeat(2001) };
      await expect(SolicitudService.crearSolicitud(invalido)).rejects.toThrow(ValidationError);
    });

    it('datos con espacios: Zod hace trim antes de insertar', async () => {
      mockSolicitudRepo.obtenerPorId.mockResolvedValue(solicitudEnviada);
      mockCorreos.enviarSolicitud.mockResolvedValue(envioOk);

      const conEspacios = {
        nombre: '  Ana Pérez  ',
        correo: '  ana@ejemplo.com  ',
        asunto: '  Consulta  ',
        mensaje: '  Hola mundo  ',
      };
      await SolicitudService.crearSolicitud(conEspacios);

      expect(mockSolicitudRepo.crear).toHaveBeenCalledWith({
        nombre: 'Ana Pérez',
        correo: 'ana@ejemplo.com',
        asunto: 'Consulta',
        mensaje: 'Hola mundo',
      });
    });
  });

  // ==================================================
  // listarSolicitudes
  // ==================================================
  describe('listarSolicitudes', () => {
    it('delega en el repositorio con page y limit', async () => {
      const pagina = {
        items: [solicitudCreada],
        total: 1,
        page: 2,
        limit: 5,
        totalPaginas: 1,
      };
      mockSolicitudRepo.listar.mockResolvedValue(pagina);

      const resultado = await SolicitudService.listarSolicitudes(2, 5);

      expect(mockSolicitudRepo.listar).toHaveBeenCalledWith(2, 5);
      // Forma HTTP: { data, total, page, limit, totalPaginas }
      expect(resultado).toEqual({
        data: [solicitudCreada],
        total: 1,
        page: 2,
        limit: 5,
        totalPaginas: 1,
      });
    });

    it('usa valores por defecto page=1, limit=10', async () => {
      mockSolicitudRepo.listar.mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        limit: 10,
        totalPaginas: 1,
      });

      await SolicitudService.listarSolicitudes();

      expect(mockSolicitudRepo.listar).toHaveBeenCalledWith(1, 10);
    });
  });

  // ==================================================
  // obtenerDetalle
  // ==================================================
  describe('obtenerDetalle', () => {
    it('devuelve la solicitud junto con su bitácora', async () => {
      const bitacora = [
        {
          id: 10,
          solicitud_id: 1,
          respuesta_api: { messageId: 'abc' },
          codigo_http: 200,
          fecha_envio: new Date(),
        },
      ];
      mockSolicitudRepo.obtenerPorId.mockResolvedValue(solicitudEnviada);
      mockBitacoraRepo.obtenerPorSolicitudId.mockResolvedValue(bitacora);

      const detalle = await SolicitudService.obtenerDetalle(1);

      expect(mockSolicitudRepo.obtenerPorId).toHaveBeenCalledWith(1);
      expect(mockBitacoraRepo.obtenerPorSolicitudId).toHaveBeenCalledWith(1);
      expect(detalle).toEqual({ ...solicitudEnviada, bitacora });
    });

    it('lanza NotFoundError si la solicitud no existe', async () => {
      mockSolicitudRepo.obtenerPorId.mockResolvedValue(null);

      await expect(SolicitudService.obtenerDetalle(999)).rejects.toThrow(NotFoundError);
      await expect(SolicitudService.obtenerDetalle(999)).rejects.toMatchObject({
        statusCode: 404,
      });
      expect(mockBitacoraRepo.obtenerPorSolicitudId).not.toHaveBeenCalled();
    });
  });

  // ==================================================
  // reintentarEnvio
  // ==================================================
  describe('reintentarEnvio', () => {
    it('reintenta una solicitud en ERROR y actualiza a ENVIADO si tiene éxito', async () => {
      mockSolicitudRepo.obtenerPorId.mockResolvedValue(solicitudError);
      mockCorreos.reintentar.mockResolvedValue(envioOk);

      const resultado = await SolicitudService.reintentarEnvio(1);

      expect(mockCorreos.reintentar).toHaveBeenCalledWith({
        id: 1,
        nombre: solicitudError.nombre,
        correo: solicitudError.correo,
        asunto: solicitudError.asunto,
        mensaje: solicitudError.mensaje,
      });
      expect(mockSolicitudRepo.actualizarEstadoCorreo).toHaveBeenCalledWith(1, 'ENVIADO');
      expect(mockBitacoraRepo.registrar).toHaveBeenCalledWith({
        solicitudId: 1,
        respuestaApi: envioOk.respuesta,
        codigoHttp: 200,
      });
      expect(resultado.estado_correo).toBe('ENVIADO');
    });

    it('si el reintento vuelve a fallar: sigue en ERROR y registra nueva bitácora', async () => {
      mockSolicitudRepo.obtenerPorId.mockResolvedValue(solicitudError);
      mockCorreos.reintentar.mockResolvedValue(envioError);

      const resultado = await SolicitudService.reintentarEnvio(1);

      expect(mockSolicitudRepo.actualizarEstadoCorreo).toHaveBeenCalledWith(1, 'ERROR');
      expect(mockBitacoraRepo.registrar).toHaveBeenCalledTimes(1);
      expect(resultado.estado_correo).toBe('ERROR');
    });

    it('lanza NotFoundError si la solicitud no existe', async () => {
      mockSolicitudRepo.obtenerPorId.mockResolvedValue(null);

      await expect(SolicitudService.reintentarEnvio(999)).rejects.toThrow(NotFoundError);
      expect(mockCorreos.reintentar).not.toHaveBeenCalled();
    });

    it('lanza ConflictError si la solicitud no está en estado ERROR', async () => {
      mockSolicitudRepo.obtenerPorId.mockResolvedValue(solicitudEnviada); // ENVIADO

      await expect(SolicitudService.reintentarEnvio(1)).rejects.toThrow(ConflictError);
      await expect(SolicitudService.reintentarEnvio(1)).rejects.toMatchObject({
        statusCode: 409,
      });
      expect(mockCorreos.reintentar).not.toHaveBeenCalled();
    });

    it('lanza ConflictError si está PENDIENTE (solo se reintenta ERROR)', async () => {
      mockSolicitudRepo.obtenerPorId.mockResolvedValue(solicitudCreada); // PENDIENTE

      await expect(SolicitudService.reintentarEnvio(1)).rejects.toThrow(ConflictError);
      expect(mockCorreos.reintentar).not.toHaveBeenCalled();
    });
  });
});
