import axiosClient, { refreshAccessToken } from './axiosClient';
import store from '../store/store';
import { createSseParser } from './sseParser';

// AI service chưa cấu hình thì ẩn trợ lý và màn hình tài liệu. URL phải kết thúc bằng "/".
export const getAiBaseUrl = () => import.meta.env.VITE_AI_BASE_URL;
export const isAiEnabled = () => Boolean(getAiBaseUrl());

// Dùng lại axiosClient (token, tự refresh, bóc response.data), chỉ đổi base URL
const ai = () => ({ baseURL: getAiBaseUrl() });

const streamRequest = (token, body, signal) =>
    fetch(`${getAiBaseUrl()}api/v1/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
        signal,
    });

const aiApi = {
    listConversations: () => axiosClient.get('api/v1/conversations', ai()),
    getMessages: (id) => axiosClient.get(`api/v1/conversations/${id}/messages`, ai()),
    deleteConversation: (id) => axiosClient.delete(`api/v1/conversations/${id}`, ai()),

    // Tell the AI service what the user decided about a confirmed action (audit only)
    reportActionOutcome: (id, status, detail) =>
        axiosClient.post(`api/v1/actions/${id}/outcome`, { status, detail }, ai()),

    listDocuments: () => axiosClient.get('api/v1/ingestion/documents', ai()),
    uploadDocument: (file, title) => {
        const form = new FormData();
        form.append('file', file);
        if (title) {
            form.append('title', title);
        }
        return axiosClient.post('api/v1/ingestion/documents', form, {
            ...ai(),
            headers: { 'Content-Type': 'multipart/form-data' },
        });
    },
    reindexDocument: (id) => axiosClient.post(`api/v1/ingestion/documents/${id}/reindex`, null, ai()),
    deleteDocument: (id) => axiosClient.delete(`api/v1/ingestion/documents/${id}`, ai()),

    // axios trên trình duyệt không stream được nên SSE dùng fetch
    async streamChat({ conversationId, message, signal, onEvent }) {
        const body = { conversationId, message };
        let response = await streamRequest(store.getState().auth.accessToken, body, signal);
        if (response.status === 401) {
            response = await streamRequest(await refreshAccessToken(), body, signal);
        }
        if (!response.ok) {
            const error = new Error(`Chat request failed: ${response.status}`);
            error.status = response.status;
            throw error;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        const parse = createSseParser(onEvent);
        for (;;) {
            const { done, value } = await reader.read();
            if (done) {
                break;
            }
            parse(decoder.decode(value, { stream: true }));
        }
    },
};

export default aiApi;
