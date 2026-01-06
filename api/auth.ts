import type { VercelRequest, VercelResponse } from '@vercel/node';
import { serialize } from 'cookie';

interface AuthResponse {
    success: boolean;
    data: {
        token: string;
        refreshToken: string;
        expiresIn: number;
        refreshExpiresIn: number;
    };
}

export default async function handler(
    req: VercelRequest,
    res: VercelResponse
) {
    // 🔥 IMPORTANTE: Pega a origem exata da requisição
    const origin = req.headers.origin || req.headers.referer || 'http://localhost:3000';

    // ✅ Define CORS para TODAS as respostas (não só preflight)
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS, GET');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    // ✅ Responde ao preflight (OPTIONS)
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method === 'GET') {
        return res.status(200).send(`
            <!DOCTYPE html>
            <html lang="pt-BR">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <title>PBM Auth Proxy</title>
                <style>
                    * { margin: 0; padding: 0; box-sizing: border-box; }
                    body {
                        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
                        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                        min-height: 100vh;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        padding: 20px;
                    }
                    .container {
                        background: white;
                        border-radius: 20px;
                        box-shadow: 0 20px 60px rgba(0,0,0,0.3);
                        padding: 40px;
                        max-width: 500px;
                        width: 100%;
                    }
                    h1 {
                        color: #667eea;
                        margin-bottom: 10px;
                        font-size: 28px;
                    }
                    .status {
                        display: inline-block;
                        background: #10b981;
                        color: white;
                        padding: 6px 16px;
                        border-radius: 20px;
                        font-size: 14px;
                        font-weight: 600;
                        margin-bottom: 20px;
                    }
                    p {
                        color: #6b7280;
                        line-height: 1.6;
                        margin-bottom: 20px;
                    }
                    .info {
                        background: #f3f4f6;
                        border-radius: 12px;
                        padding: 20px;
                        margin-top: 20px;
                    }
                    .info-item {
                        display: flex;
                        justify-content: space-between;
                        padding: 8px 0;
                        border-bottom: 1px solid #e5e7eb;
                    }
                    .info-item:last-child {
                        border-bottom: none;
                    }
                    .label {
                        font-weight: 600;
                        color: #374151;
                    }
                    .value {
                        color: #667eea;
                        font-family: 'Courier New', monospace;
                    }
                    code {
                        background: #1f2937;
                        color: #10b981;
                        padding: 12px 16px;
                        border-radius: 8px;
                        display: block;
                        margin-top: 15px;
                        font-size: 13px;
                        overflow-x: auto;
                    }
                </style>
            </head>
            <body>
                <div class="container">
                    <h1>🔐 PBM Auth Proxy</h1>
                    <span class="status">✓ Online</span>
                    
                    <p>
                        Este é um proxy de autenticação serverless para a API PBM.
                        Ele gerencia tokens e cookies de forma segura.
                    </p>

                    <div class="info">
                        <div class="info-item">
                            <span class="label">Método aceito:</span>
                            <span class="value">POST</span>
                        </div>
                        <div class="info-item">
                            <span class="label">Endpoint:</span>
                            <span class="value">/api/auth</span>
                        </div>
                        <div class="info-item">
                            <span class="label">Ambiente:</span>
                            <span class="value">${process.env.NODE_ENV || 'development'}</span>
                        </div>
                        <div class="info-item">
                            <span class="label">API URL:</span>
                            <span class="value">${process.env.PBM_API_URL ? '✓ Configurada' : '✗ Não configurada'}</span>
                        </div>
                    </div>

                    <p style="margin-top: 20px; font-size: 14px;">
                        <strong>Exemplo de requisição:</strong>
                    </p>
                    <code>
POST /api/auth
Content-Type: application/json

{
  "clientId": "seu-client-id"
}
                    </code>
                </div>
            </body>
            </html>
        `);
    }

    // ✅ Valida método
    if (req.method !== 'POST') {
        return res.status(405).json({
            success: false,
            message: 'Method not allowed'
        });
    }

    try {
        // Parse do body
        const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
        const { clientId } = body || {};

        if (!clientId) {
            return res.status(400).json({
                success: false,
                message: 'clientId missing'
            });
        }

        // Valida ENV
        if (!process.env.PBM_API_URL) {
            console.error('❌ PBM_API_URL not configured');
            return res.status(500).json({
                success: false,
                message: 'Server configuration error'
            });
        }

        // Faz requisição para API
        const response = await fetch(`${process.env.PBM_API_URL}/auth`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                storeId: process.env.PBM_STORE_ID,
                storeName: process.env.PBM_STORE_NAME,
                clientId
            })
        });

        if (!response.ok) {
            console.error('❌ API returned:', response.status);
            return res.status(response.status).json({
                success: false,
                message: 'Authentication failed'
            });
        }

        const data: AuthResponse = await response.json();

        if (!data.success) {
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials'
            });
        }
        
        return res.status(200).json({
            success: true,
            tokens: {
                token: data.data.token,
                refreshToken: data.data.refreshToken
            }
        });

    } catch (err) {
        console.error('🔥 SERVERLESS ERROR:', err);
        return res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
}