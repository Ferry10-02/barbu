import { createApp } from './app';
import { env } from './config/env';

const app = createApp();

app.listen(env.PORT, () => {
  console.log(`SI-BARBU Backend API berjalan di http://localhost:${env.PORT}`);
  console.log(`Dokumentasi OpenAPI/Swagger: http://localhost:${env.PORT}/api/v1/docs`);
  console.log(`Zona waktu tampilan: ${env.APP_TIMEZONE}`);
});
