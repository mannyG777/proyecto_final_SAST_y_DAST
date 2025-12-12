// db.js
const mysql = require('mysql2');

// Crear conexión
const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',          // Cambia si usas otro usuario
  password: 'root123',   // Cambia si tu clave es diferente
  database: 'webapp_db'  // La base de datos donde guardarás los usuarios
});

// Conectar a la base de datos
db.connect((err) => {
  if (err) {
    console.error('❌ Error conectando a MariaDB/MySQL:');
    console.error(err.message);
    return;
  }
  console.log('✅ Conectado a MariaDB/MySQL correctamente');
});

// Exportar conexión
module.exports = db;
