import axios from 'axios';
import type { EnviarCorreoPayload } from '../src/services/correos.service';
import {
  correosService,
  construirPayload,
  obtenerDestinatariosConfig,
  SolicitudParaEnvio,
} from '../src/services/correos.service';

// Mock completo de axios: axios.post pasa a ser jest.fn()
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

const solicitud: SolicitudParaEnvio = {
  id: 42,
  nombre: 'Ana',
  correo: 'destino@ejemplo.com',
  asunto: 'Asunto',
  mensaje: 'Contenido',
};

describe('correosService', () => {
  beforeEach(() => {
    process.env.API_CORREOS_URL = 'https://api.byb.test';
    process.env.API_CORREOS_KEY = 'test-key-123';
    delete process.env.API_CORREOS_MODE;
    delete process.env.CORREOS_TO;
    delete process.env.CORREOS_CC;
    delete process.env.CORREOS_BCC;
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // ---------- Éxito ----------
  it('envío exitoso (200): devuelve ok=true, codigoHttp=200 y la respuesta', async () => {
    mockedAxios.post.mockResolvedValueOnce({
      status: 200,
      data: { messageId: 'abc-123' },
    } as never);

    const resultado = await correosService.enviarSolicitud(solicitud);

    expect(resultado).toEqual({
      ok: true,
      codigoHttp: 200,
      respuesta: { messageId: 'abc-123' },
    });

    // Verifica contrato: URL, headers y body
    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
    const [url, payload, config] = mockedAxios.post.mock.calls[0];
    expect(url).toBe('https://api.byb.test/api/emails/send');
    expect(config).toMatchObject({
      headers: {
        Authorization: 'Bearer test-key-123',
        'Content-Type': 'application/json',
      },
      timeout: expect.any(Number),
    });
    expect(payload).toEqual({
      to: ['destino@ejemplo.com'],
      cc: [],
      bcc: [],
      subject: 'Asunto',
      body: 'Contenido',
      priority: 'normal',
      attachments: [],
      templateData: { companyName: 'BYB', headerTitle: 'Asunto' },
    });
  });

  // ---------- Error HTTP 500 ----------
  it('error 500 del API: devuelve ok=false, codigoHttp=500 y la respuesta del API', async () => {
    const error = {
      isAxiosError: true,
      response: {
        status: 500,
        data: { message: 'Internal server error' },
      },
      message: 'Request failed with status code 500',
    };
    mockedAxios.post.mockRejectedValueOnce(error);
    (axios.isAxiosError as unknown as jest.Mock).mockReturnValueOnce(true);

    const resultado = await correosService.enviarSolicitud(solicitud);

    expect(resultado.ok).toBe(false);
    expect(resultado.codigoHttp).toBe(500);
    expect(resultado.respuesta).toEqual({ message: 'Internal server error' });
  });

  // ---------- Timeout ----------
  it('timeout: devuelve ok=false, codigoHttp=null y mensaje de timeout', async () => {
    const error = {
      isAxiosError: true,
      code: 'ECONNABORTED',
      message: 'timeout of 10000ms exceeded',
    };
    mockedAxios.post.mockRejectedValueOnce(error);
    (axios.isAxiosError as unknown as jest.Mock).mockReturnValueOnce(true);

    const resultado = await correosService.enviarSolicitud(solicitud);

    expect(resultado.ok).toBe(false);
    expect(resultado.codigoHttp).toBeNull();
    expect(resultado.error).toMatch(/tiempo de espera/i);
  });

  // ---------- Error de red ----------
  it('error de red (sin response): devuelve ok=false, codigoHttp=null y no lanza', async () => {
    const error = {
      isAxiosError: true,
      code: 'ENOTFOUND',
      message: 'getaddrinfo ENOTFOUND api.byb.test',
    };
    mockedAxios.post.mockRejectedValueOnce(error);
    (axios.isAxiosError as unknown as jest.Mock).mockReturnValueOnce(true);

    await expect(correosService.enviarSolicitud(solicitud)).resolves.toMatchObject({
      ok: false,
      codigoHttp: null,
      error: expect.stringMatching(/red/i),
    });
  });

  // ---------- Configuración ausente ----------
  it('sin API_CORREOS_URL/KEY: devuelve ok=false sin llamar a axios', async () => {
    delete process.env.API_CORREOS_URL;
    delete process.env.API_CORREOS_KEY;

    const resultado = await correosService.enviarSolicitud(solicitud);

    expect(resultado).toMatchObject({ ok: false, codigoHttp: null });
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  // ---------- Reintentos ----------
  it('reintentar: reintenta hasta tener éxito', async () => {
    const err500 = {
      isAxiosError: true,
      response: { status: 500, data: { message: 'fail' } },
      message: 'Request failed with status code 500',
    };
    mockedAxios.post
      .mockRejectedValueOnce(err500)
      .mockResolvedValueOnce({ status: 200, data: { messageId: 'ok' } } as never);
    (axios.isAxiosError as unknown as jest.Mock).mockReturnValueOnce(true);

    const resultado = await correosService.reintentar(solicitud, 3, 1);

    expect(resultado).toMatchObject({ ok: true, codigoHttp: 200 });
    expect(mockedAxios.post).toHaveBeenCalledTimes(2);
  });

  it('reintentar: agota los intentos y devuelve el último error', async () => {
    const err500 = {
      isAxiosError: true,
      response: { status: 500, data: { message: 'fail' } },
      message: 'Request failed with status code 500',
    };
    mockedAxios.post.mockRejectedValue(err500);
    (axios.isAxiosError as unknown as jest.Mock).mockReturnValue(true);

    const resultado = await correosService.reintentar(solicitud, 3, 1);

    expect(resultado).toMatchObject({ ok: false, codigoHttp: 500 });
    expect(mockedAxios.post).toHaveBeenCalledTimes(3);
  });

  // ---------- Destinatarios fijos del .env ----------
  it('obtenerDestinatariosConfig: lee CORREOS_TO/CC/BCC del .env, separados por coma', () => {
    process.env.CORREOS_TO = 'luis@x.com, Maria@X.com';
    process.env.CORREOS_CC = 'contabilidad@x.com';
    process.env.CORREOS_BCC = 'auditoria@x.com';

    const config = obtenerDestinatariosConfig();
    expect(config).toEqual({
      to: ['luis@x.com', 'maria@x.com'],
      cc: ['contabilidad@x.com'],
      bcc: ['auditoria@x.com'],
    });
  });

  it('obtenerDestinatariosConfig: sin variables devuelve listas vacías', () => {
    expect(obtenerDestinatariosConfig()).toEqual({ to: [], cc: [], bcc: [] });
  });

  it('payload: CORREOS_TO se suma al correo del solicitante en "to" (sin duplicados)', async () => {
    process.env.CORREOS_TO = 'mesa-ayuda@byb.com, ana@ejemplo.com'; // duplicado del solicitante
    process.env.CORREOS_CC = 'soporte@byb.com';
    process.env.CORREOS_BCC = 'auditoria@byb.com';
    mockedAxios.post.mockResolvedValueOnce({ status: 200, data: { messageId: 'x' } } as never);

    await correosService.enviarSolicitud(solicitud);

    const payload = mockedAxios.post.mock.calls[0][1] as EnviarCorreoPayload;
    expect(payload.to).toEqual(['destino@ejemplo.com', 'mesa-ayuda@byb.com', 'ana@ejemplo.com']);
    expect(payload.cc).toEqual(['soporte@byb.com']);
    expect(payload.bcc).toEqual(['auditoria@byb.com']);
  });

  it('payload: sin CORREOS_* el to es solo el correo del solicitante', async () => {
    mockedAxios.post.mockResolvedValueOnce({ status: 200, data: { messageId: 'x' } } as never);

    await correosService.enviarSolicitud(solicitud);

    const payload = mockedAxios.post.mock.calls[0][1] as EnviarCorreoPayload;
    expect(payload.to).toEqual(['destino@ejemplo.com']);
    expect(payload.cc).toEqual([]);
    expect(payload.bcc).toEqual([]);
  });

  // ---------- Payload ----------
  it('construirPayload: arma el contrato B&B correctamente', () => {
    const payload = construirPayload(solicitud);
    expect(payload.to).toEqual(['destino@ejemplo.com']);
    expect(payload.templateData?.companyName).toBe('BYB');
    expect(payload.templateData?.headerTitle).toBe('Asunto');
  });

  // ---------- Modo mock ----------
  it('API_CORREOS_MODE=mock: responde exitoso sin llamar a axios (URL/KEY vacías)', async () => {
    delete process.env.API_CORREOS_URL;
    delete process.env.API_CORREOS_KEY;
    process.env.API_CORREOS_MODE = 'mock';

    const resultado = await correosService.enviarSolicitud(solicitud);

    expect(resultado.ok).toBe(true);
    expect(resultado.codigoHttp).toBe(200);
    expect(resultado.respuesta).toMatchObject({ status: 'accepted', mock: true });
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it('API_CORREOS_MODE=mock: incluye destinatario y asunto de la solicitud', async () => {
    process.env.API_CORREOS_MODE = 'MOCK'; // case-insensitive

    const resultado = await correosService.enviarSolicitud(solicitud);

    expect(resultado.respuesta).toMatchObject({
      destinatario: 'destino@ejemplo.com',
      asunto: 'Asunto',
    });
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it('API_CORREOS_MODE=real (default): llama a la API externa', async () => {
    process.env.API_CORREOS_MODE = 'real';
    mockedAxios.post.mockResolvedValueOnce({ status: 200, data: { messageId: 'x' } } as never);

    const resultado = await correosService.enviarSolicitud(solicitud);

    expect(resultado.ok).toBe(true);
    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
  });

  it('sin API_CORREOS_MODE: comportamiento real (necesita URL/KEY)', async () => {
    delete process.env.API_CORREOS_URL;
    delete process.env.API_CORREOS_KEY;

    const resultado = await correosService.enviarSolicitud(solicitud);

    expect(resultado.ok).toBe(false);
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });
});
