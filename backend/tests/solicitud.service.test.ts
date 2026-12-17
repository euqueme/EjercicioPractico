import { SolicitudService, CrearSolicitudInput } from '../src/services/solicitudes.service';
import { SolicitudRepository } from '../src/repositories/solicitudes.repository';
import { ArchivosRepository } from '../src/repositories/archivos.repository';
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

jest.mock('../src/repositories/archivos.repository', () => ({
  ArchivosRepository: {
    guardar: jest.fn(),
    guardarVarios: jest.fn(),
    listarPorSolicitud: jest.fn().mockResolvedValue([]),
    listarMetadatosPorSolicitud: jest.fn().mockResolvedValue([]),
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
const mockArchivosRepo = ArchivosRepository as jest.Mocked<typeof ArchivosRepository>;
const mockBitacoraRepo = BitacoraRepository as jest.Mocked<typeof BitacoraRepository>;
const mockCorreos = correosService as jest.Mocked<typeof correosService>;

// ===== Datos de prueba =====
const inputValido: CrearSolicitudInput = {
  nombre: 'Ana Pérez',
  correo: 'ana@ejemplo.com',
  asunto: 'Consulta importante',
  mensaje: 'Hola, quisiera información sobre el servicio.',
};

/** Adjunto válido en base64 (contenido "Hola mundo" = 10 bytes) */
const ADJUNTO_VALIDO = {
  filename: 'carta.pdf',
  contentType: 'application/pdf',
  contentBase64: Buffer.from('Hola mundo PDF').toString('base64'),
};

const solicitudCreada = {
  id: 1,
  nombre: 'Ana Pérez',
  correo: 'ana@ejemplo.com',
  asunto: 'Consulta importante',
  mensaje: 'Hola, quisiera información sobre el servicio.',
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
      expect(mockSolicitudRepo.crear).toHaveBeenCalledWith(
        expect.objectContaining({ nombre: inputValido.nombre })
      );
      // 2. Envió el correo con los datos de la solicitud (sin adjuntos)
      expect(mockCorreos.enviarSolicitud).toHaveBeenCalledWith({
        id: 1,
        nombre: inputValido.nombre,
        correo: inputValido.correo,
        asunto: inputValido.asunto,
        mensaje: inputValido.mensaje,
        attachments: [],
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

    it('adjuntos válidos: se guardan, se envían a la API y aparecen en el payload', async () => {
      mockCorreos.enviarSolicitud.mockResolvedValue(envioOk);
      mockArchivosRepo.guardarVarios.mockResolvedValue([]);

      await SolicitudService.crearSolicitud({ ...inputValido, attachments: [ADJUNTO_VALIDO] });

      // 1. Persistidos en solicitud_archivos
      expect(mockArchivosRepo.guardarVarios).toHaveBeenCalledWith(1, [ADJUNTO_VALIDO]);
      // 2. Incluidos en el payload del contrato B&B
      expect(mockCorreos.enviarSolicitud).toHaveBeenCalledWith(
        expect.objectContaining({ attachments: [ADJUNTO_VALIDO] })
      );
    });

    it('más de 5 adjuntos: ValidationError y no se guarda nada', async () => {
      const demasiados = Array.from({ length: 6 }, (_, i) => ({
        ...ADJUNTO_VALIDO,
        filename: `archivo-${i}.pdf`,
      }));

      await expect(
        SolicitudService.crearSolicitud({ ...inputValido, attachments: demasiados })
      ).rejects.toThrow(ValidationError);
      expect(mockArchivosRepo.guardarVarios).not.toHaveBeenCalled();
    });

    it('contentBase64 inválido: ValidationError', async () => {
      const invalido = {
        ...inputValido,
        attachments: [{ ...ADJUNTO_VALIDO, contentBase64: 'no-es-base64!!!' }],
      };
      await expect(SolicitudService.crearSolicitud(invalido)).rejects.toThrow(ValidationError);
      expect(mockArchivosRepo.guardarVarios).not.toHaveBeenCalled();
    });

    it('contentType inválido: ValidationError', async () => {
      const invalido = {
        ...inputValido,
        attachments: [{ ...ADJUNTO_VALIDO, contentType: 'pdf' }],
      };
      await expect(SolicitudService.crearSolicitud(invalido)).rejects.toThrow(ValidationError);
    });

    it('adjunto mayor a 5 MB: ValidationError', async () => {
      const grande = Buffer.alloc(5 * 1024 * 1024 + 1).toString('base64');
      const invalido = {
        ...inputValido,
        attachments: [{ ...ADJUNTO_VALIDO, contentBase64: grande }],
      };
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
      await SolicitudService.crearSolicitud(conEspacios as unknown as CrearSolicitudInput);

      expect(mockSolicitudRepo.crear).toHaveBeenCalledWith(
        expect.objectContaining({
          nombre: 'Ana Pérez',
          correo: 'ana@ejemplo.com',
          asunto: 'Consulta',
          mensaje: 'Hola mundo',
        })
      );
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
    it('devuelve la solicitud junto con su bitácora y adjuntos', async () => {
      const bitacora = [
        {
          id: 10,
          solicitud_id: 1,
          respuesta_api: { messageId: 'abc' },
          codigo_http: 200,
          fecha_envio: new Date(),
        },
      ];
      const metadatos = [
        {
          id: 7,
          solicitud_id: 1,
          filename: 'carta.pdf',
          content_type: 'application/pdf',
          creado_en: new Date(),
        },
      ];
      mockSolicitudRepo.obtenerPorId.mockResolvedValue(solicitudEnviada);
      mockBitacoraRepo.obtenerPorSolicitudId.mockResolvedValue(bitacora);
      mockArchivosRepo.listarMetadatosPorSolicitud.mockResolvedValue(metadatos);

      const detalle = await SolicitudService.obtenerDetalle(1);

      expect(mockArchivosRepo.listarMetadatosPorSolicitud).toHaveBeenCalledWith(1);
      expect(detalle).toEqual({ ...solicitudEnviada, bitacora, archivos: metadatos });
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
    it('reintenta una solicitud en ERROR reenviando sus adjuntos persistidos', async () => {
      const archivosPersistidos = [
        {
          id: 7,
          solicitud_id: 1,
          filename: ADJUNTO_VALIDO.filename,
          content_type: ADJUNTO_VALIDO.contentType,
          content_base64: ADJUNTO_VALIDO.contentBase64,
          creado_en: new Date(),
        },
      ];
      mockSolicitudRepo.obtenerPorId.mockResolvedValue(solicitudError);
      mockArchivosRepo.listarPorSolicitud.mockResolvedValue(archivosPersistidos);
      mockCorreos.reintentar.mockResolvedValue(envioOk);

      const resultado = await SolicitudService.reintentarEnvio(1);

      // Adjuntos persistidos se reenvían en el reintento
      expect(mockCorreos.reintentar).toHaveBeenCalledWith(
        expect.objectContaining({
          attachments: [ADJUNTO_VALIDO],
        })
      );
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
