const http = require('http');

const BASE_URL = 'localhost';
const PORT = 3000;
const TOKEN = process.argv[2]; // passa o token como argumento

if (!TOKEN) {
  console.error('❌ Uso: node performance-test.js <token>');
  process.exit(1);
}

const makeRequest = (path, method = 'GET') => {
  return new Promise((resolve) => {
    const start = Date.now();
    const options = {
      hostname: BASE_URL,
      port: PORT,
      path,
      method,
      headers: { Authorization: `Bearer ${TOKEN}` }
    };

    const req = http.request(options, (res) => {
      res.on('data', () => {});
      res.on('end', () => resolve({ status: res.statusCode, duration: Date.now() - start }));
    });

    req.on('error', () => resolve({ status: 0, duration: Date.now() - start }));
    req.end();
  });
};

const runTest = async (label, path, totalRequests = 20) => {
  console.log(`\n🔄 Testando: ${label}`);
  const results = [];

  for (let i = 0; i < totalRequests; i++) {
    const result = await makeRequest(path);
    results.push(result.duration);
    process.stdout.write('.');
  }

  const avg     = (results.reduce((a, b) => a + b, 0) / results.length).toFixed(2);
  const min     = Math.min(...results);
  const max     = Math.max(...results);
  const abaixo50 = results.filter(r => r < 50).length;

  console.log(`
  ✅ Requisições : ${totalRequests}
  ⏱  Média       : ${avg}ms
  ⬇️  Mínimo      : ${min}ms
  ⬆️  Máximo      : ${max}ms
  ⚡ Abaixo 50ms : ${abaixo50}/${totalRequests}
  `);
};

const main = async () => {
  console.log('🚀 Iniciando análise de performance...');
  console.log(`📡 Servidor: http://${BASE_URL}:${PORT}`);
  console.log(`🕐 ${new Date().toISOString()}`);

  await runTest('Listar tarefas (sem cache)', '/api/tasks');
  await runTest('Listar tarefas (com cache)', '/api/tasks');
  await runTest('Listar com filtro de prioridade', '/api/tasks?priority=high');
  await runTest('Estatísticas', '/api/tasks/stats/summary');
  await runTest('Health check', '/health');

  console.log('\n✅ Teste concluído!');
};

main();