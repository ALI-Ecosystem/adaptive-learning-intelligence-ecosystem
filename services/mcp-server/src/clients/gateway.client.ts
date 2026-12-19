import axios, { type AxiosInstance } from 'axios';

export class GatewayClient {
  private readonly client: AxiosInstance;

  constructor(baseURL: string) {
    this.client = axios.create({ baseURL, timeout: 5000 });
  }

  async sendLearningInteraction(payload: Record<string, unknown>): Promise<void> {
    await this.client.post('/learning-interactions', { source: 'mcp', payload });
  }
}
