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
    const origin = req.headers.origin || 'http://localhost:3000';

    // ✅ Define CORS para TODAS as respostas (não só preflight)
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    // ✅ Responde ao preflight (OPTIONS)
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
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

        // Configura cookies
        const isProd = process.env.NODE_ENV === 'production';

        res.setHeader('Set-Cookie', [
            serialize('pbm-token', data.data.token, {
                path: '/',
                maxAge: data.data.expiresIn,
                sameSite: isProd ? 'none' : 'lax',
                httpOnly: false,
                secure: isProd
            }),
            serialize('pbm-token-refresh', data.data.refreshToken, {
                path: '/',
                maxAge: data.data.refreshExpiresIn,
                sameSite: isProd ? 'none' : 'lax',
                httpOnly: false,
                secure: isProd
            })
        ]);

        return res.status(200).json({ success: true });

    } catch (err) {
        console.error('🔥 SERVERLESS ERROR:', err);
        return res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
}