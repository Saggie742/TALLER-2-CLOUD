const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { parseEnv } = require('node:util');

try {
  const root = path.resolve(__dirname, '..');
  const envPath = path.join(root, '.env');
  const existing = fs.existsSync(envPath);
  let content;

  if (existing) {
    content = fs.readFileSync(envPath, 'utf8');
  } else {
    content = fs.readFileSync(path.join(root, '.env.example'), 'utf8')
      .replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

    const values = {
      POSTGRES_PASSWORD: randomBytes(24).toString('hex'),
      AUTH_JWT_SECRET: randomBytes(48).toString('hex'),
    };

    for (const [key, value] of Object.entries(values)) {
      const pattern = new RegExp(`^${key}=.*$`, 'm');
      if (!pattern.test(content)) throw new Error(`Falta ${key} en .env.example.`);
      content = content.replace(pattern, `${key}=${value}`);
    }

    if (!content.endsWith('\n')) content += '\n';
  }

  const env = parseEnv(content.replace(/^\uFEFF/, ''));
  const required = [
    'POSTGRES_DB', 'POSTGRES_USER', 'POSTGRES_PASSWORD', 'AUTH_JWT_SECRET',
    'AWS_REGION', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'S3_BUCKET', 'SQS_QUEUE_NAME',
  ];

  for (const key of required) {
    if (!env[key]?.trim()) throw new Error(`Completa ${key} en el archivo .env local.`);
  }

  if (env.POSTGRES_PASSWORD === 'CAMBIAR_EN_ENV_LOCAL') {
    throw new Error('POSTGRES_PASSWORD conserva el valor de ejemplo. Configura tu .env local.');
  }
  if (env.AUTH_JWT_SECRET.length < 64) {
    throw new Error('AUTH_JWT_SECRET debe tener al menos 64 caracteres en tu .env local.');
  }

  for (const directory of ['storage', 'storage/incoming', 'storage/objects']) {
    const absolute = path.join(root, directory);
    fs.mkdirSync(absolute, { recursive: true, mode: 0o700 });
    fs.accessSync(absolute, fs.constants.R_OK | fs.constants.W_OK | fs.constants.X_OK);
  }

  if (!existing) fs.writeFileSync(envPath, content, { flag: 'wx', mode: 0o600 });

  console.log(existing ? 'Se conserva el archivo .env existente.' : 'Archivo .env local creado con claves propias.');
  console.log('Directorios de almacenamiento preparados.');
} catch (error) {
  console.error(`No se pudo preparar el entorno: ${error.message}`);
  process.exitCode = 1;
}