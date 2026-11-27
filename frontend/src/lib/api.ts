// Cliente de API para comunicarse con el backend FastAPI
import axios, { AxiosInstance } from "axios";

const API_BASE =
  typeof window !== "undefined"
    ? (window as any).ENV?.API_URL || "/api"
    : process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export class ApiClient {
  private client: AxiosInstance;

  constructor(baseURL: string = API_BASE, token?: string) {
    this.client = axios.create({
      baseURL: `${baseURL}/api/v1`,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

    // Interceptor para inyectar el token JWT desde localStorage
    this.client.interceptors.request.use((config) => {
      const t = localStorage.getItem("token");
      if (t) {
        config.headers.Authorization = `Bearer ${t}`;
      }
      return config;
    });
  }

  setToken(token: string) {
    this.client.defaults.headers.Authorization = `Bearer ${token}`;
    localStorage.setItem("token", token);
  }

  clearToken() {
    delete this.client.defaults.headers.Authorization;
    localStorage.removeItem("token");
  }

  // ---- Auth ----
  async register(data: { email: string; password: string; full_name?: string }) {
    return this.client.post("/auth/register", data);
  }

  async login(data: { email: string; password: string }) {
    const res = await this.client.post("/auth/login", data);
    this.setToken(res.data.access_token);
    return res.data;
  }

  async me() {
    return this.client.get("/auth/me");
  }

  logout() {
    this.clearToken();
  }

  // ---- Matches ----
  async listMatches() {
    return this.client.get("/matches");
  }

  async createMatch(data: any) {
    return this.client.post("/matches", data);
  }

  async getMatch(id: string) {
    return this.client.get(`/matches/${id}`);
  }

  // ---- Clips ----
  async listClips(params?: { status?: string; skip?: number; limit?: number }) {
    return this.client.get("/clips", { params });
  }

  async createClip(data: any) {
    return this.client.post("/clips", data);
  }

  async getClip(id: string) {
    return this.client.get(`/clips/${id}`);
  }

  async updateClip(id: string, data: any) {
    return this.client.patch(`/clips/${id}`, data);
  }

  async approveClip(id: string) {
    return this.client.post(`/clips/${id}/approve`);
  }

  async rejectClip(id: string) {
    return this.client.post(`/clips/${id}/reject`);
  }

  // ---- Publications ----
  async listPublications(params?: { platform?: string; status?: string }) {
    return this.client.get("/publications", { params });
  }

  async createPublication(data: any) {
    return this.client.post("/publications", data);
  }

  async getPublication(id: string) {
    return this.client.get(`/publications/${id}`);
  }

  // ---- IA (Claude) ----
  async suggestCuts(data: {
    duration_seconds: number;
    template?: string;
    sport?: string;
  }) {
    return this.client.post("/ia/suggest-cuts", data);
  }

  async generateTitleAndDescription(data: {
    title: string;
    template?: string;
    platform?: string;
    match_name?: string | null;
    competition?: string | null;
  }) {
    return this.client.post("/ia/title-description", data);
  }

  async recommendTemplate(data: {
    action_type: string;
    sport?: string;
  }) {
    return this.client.post("/ia/recommend-template", data);
  }

  async enhanceClip(data: {
    clip_title: string;
    clip_description?: string | null;
    template?: string;
    crop_mode?: string;
    slow_motion?: boolean;
  }) {
    return this.client.post("/ia/enhance", data);
  }
}

export const api = new ApiClient();
