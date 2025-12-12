// server.js (CÓDIGO COMPLETO CON MULTIPLE, ELIMINACIÓN Y VOLVER ATRÁS)
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcrypt');
const path = require('path');
const db = require('./db'); 
const expressLayouts = require('express-ejs-layouts');
const multer = require('multer'); 
const fs = require('fs'); // Para borrar archivos en caso de error o eliminación

const app = express();

// ======================================================
// CONFIGURACIÓN DE MULTER
// ======================================================

// Configuración de Multer para almacenamiento
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        // Guarda los archivos en public/uploads
        const uploadDir = path.join(__dirname, 'public/uploads');
        // Asegurarse de que la carpeta exista
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir); 
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ storage: storage });

// Middlewares
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: 'mi_secreto',
  resave: false,
  saveUninitialized: true
}));

app.use(expressLayouts);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('layout', 'layout'); 

// Middleware para pasar usuario a vistas
app.use((req, res, next) => {
  res.locals.currentUser = req.session.user;
  next();
});

// ======================================================
//  MIDDLEWARE DE AUTENTICACIÓN
// ======================================================

function isAuthenticated(req, res, next) {
  if (req.session.user) {
    next();
  } else {
    res.redirect('/login');
  }
}

// ======================================================
//  RUTAS DE INICIO Y REDIRECCIÓN (PÚBLICAS)
// ======================================================

// RUTA PRINCIPAL (PÚBLICA): Página de bienvenida y control de flujo
app.get('/', (req, res) => {
  if (req.session.user) {
    const user = req.session.user;
    
    // Si el rol ya está definido, redirige al panel
    if (user.role === 'teacher' || user.role === 'student') {
      return res.redirect(`/${user.role}`); 
    }
    
    // Si está logueado pero el rol NO está definido, muestra la selección de rol
    return res.render('index', { title: 'Selección de Rol' });
  }

  // Si NO está logueado, muestra la bienvenida/login
  res.render('welcome', { title: 'Bienvenido a Aprende AClick' });
});

// Maneja la elección de rol del usuario
app.post('/set-role', isAuthenticated, (req, res) => {
  const { role } = req.body;

  if (role === 'teacher' || role === 'student') {
    req.session.user.role = role;
    res.redirect(`/${role}`);
  } else {
    res.status(400).send('Rol no válido');
  }
});

// ======================================================
//  PANELES PROTEGIDOS Y CURSOS
// ======================================================

// Panel del Profesor (Muestra cursos publicados)
app.get('/teacher', isAuthenticated, (req, res) => {
    if (req.session.user.role !== 'teacher') return res.redirect('/');
    
    const teacherId = req.session.user.id;
    // Selecciona solo los cursos de ESTE profesor
    const sql = `SELECT * FROM courses WHERE teacher_id = ? ORDER BY id DESC`;

    db.query(sql, [teacherId], (err, courses) => {
      if (err) {
        console.error("❌ Error SQL al listar cursos:", err);
        return res.status(500).render('teacher_dashboard', { 
            title: 'Panel del Profesor', 
            message: 'Error al cargar cursos.',
            courses: []
        });
      }
      
      res.render('teacher_dashboard', { 
          title: 'Panel del Profesor', 
          message: '¡Bienvenido Profesor! Crea un nuevo curso.',
          courses: courses
      });
    });
});

// Panel del Estudiante (Muestra todos los cursos)
app.get('/student', isAuthenticated, (req, res) => {
    if (req.session.user.role !== 'student') return res.redirect('/');
    
    // Selecciona TODOS los cursos y el nombre del profesor que lo creó (JOIN users)
    const sql = `SELECT c.*, u.username as teacher_name 
                 FROM courses c 
                 JOIN users u ON c.teacher_id = u.id 
                 ORDER BY c.id DESC`;

    db.query(sql, (err, courses) => {
      if (err) {
        console.error("❌ Error SQL al listar cursos (Estudiante):", err);
        return res.status(500).render('student_dashboard', { 
            title: 'Panel del Estudiante', 
            message: 'Error al cargar el catálogo de cursos.',
            courses: []
        });
      }

      res.render('student_dashboard', { 
          title: 'Panel del Estudiante', 
          message: '¡Bienvenido Estudiante! Explora los cursos disponibles.',
          courses: courses
      });
    });
});

// Ruta de Crear Curso (GET)
app.get('/create-course', isAuthenticated, (req, res) => {
    if (req.session.user.role !== 'teacher') return res.redirect('/');
    res.render('create_course', { title: 'Crear Nuevo Curso', error: null });
});

// POST para guardar el curso en la DB (CON MANEJO DE IMAGEN)
app.post('/create-course', isAuthenticated, upload.single('courseImage'), (req, res) => {
    if (req.session.user.role !== 'teacher') return res.redirect('/');
    
    const { courseName, courseDescription, contactInfo } = req.body;
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
    const teacherId = req.session.user.id; 

    // Validación de campos de texto
    if (!courseName || !courseDescription || !contactInfo) {
        // Si hay un error, borra el archivo subido para no dejar basura
        if (req.file) {
            fs.unlinkSync(req.file.path);
        }
        return res.status(400).render('create_course', { error: 'Completa todos los campos de texto.', title: 'Crear Nuevo Curso' });
    }

    // Consulta SQL para insertar el curso (incluye image_url)
    const sql = `INSERT INTO courses (title, description, contact, teacher_id, image_url) 
                 VALUES (?, ?, ?, ?, ?)`;

    db.query(sql, [courseName, courseDescription, contactInfo, teacherId, imageUrl], (err, result) => {
        if (err) {
            console.error("❌ Error SQL al crear curso:", err);
            // Si el error es después de guardar, borra la imagen subida
            if (req.file) {
                fs.unlinkSync(req.file.path);
            }
            return res.status(500).render('create_course', { error: 'Error del servidor al publicar curso.', title: 'Crear Nuevo Curso' });
        }

        res.redirect('/teacher');
    });
});

// POST para eliminar un curso
app.post('/delete-course', isAuthenticated, (req, res) => {
    // 1. Verificar si es profesor
    if (req.session.user.role !== 'teacher') {
        return res.status(403).redirect('/');
    }
    
    const { courseId } = req.body;
    const teacherId = req.session.user.id;

    if (!courseId) {
        return res.redirect('/teacher');
    }

    // A. Buscar el nombre del archivo para borrarlo del disco
    const sqlSelect = `SELECT image_url FROM courses WHERE id = ? AND teacher_id = ?`;

    db.query(sqlSelect, [courseId, teacherId], (err, results) => {
        if (err) {
            console.error("❌ Error al buscar curso para eliminar imagen:", err);
        }
        
        const course = results[0];
        const imagePath = course && course.image_url ? path.join(__dirname, 'public', course.image_url) : null;
        
        // B. Consulta SQL para ELIMINAR el curso (doble verificación: por ID y por DUEÑO)
        const sqlDelete = `DELETE FROM courses WHERE id = ? AND teacher_id = ?`;

        db.query(sqlDelete, [courseId, teacherId], (err, result) => {
            if (err) {
                console.error("❌ Error SQL al eliminar curso:", err);
                return res.status(500).send("Error del servidor al intentar eliminar el curso.");
            }
            
            // C. Si se eliminó de la DB, borrar el archivo físico (si existe)
            if (result.affectedRows > 0 && imagePath && fs.existsSync(imagePath)) {
                fs.unlink(imagePath, (unlinkErr) => {
                    if (unlinkErr) console.error(`⚠️ Error al borrar el archivo físico: ${unlinkErr}`);
                    else console.log(`🗑️ Archivo borrado: ${imagePath}`);
                });
            }

            res.redirect('/teacher');
        });
    });
});

// ======================================================
// RUTA DE NAVEGACIÓN (VOLVER ATRÁS)
// ======================================================

// RUTA para volver a la selección de rol (es decir, a la pantalla de 'Cómo desea ingresar?')
app.get('/back-to-role-select', isAuthenticated, (req, res) => {
    // Elimina el rol de la sesión del usuario
    if (req.session.user) {
        // Al no tener rol, la ruta '/' lo enviará a 'index.ejs' (Selección de rol)
        delete req.session.user.role; 
    }
    // Redirige a la ruta principal, que ahora mostrará la selección de rol
    res.redirect('/');
});


// ======================================================
//  RUTAS DE REGISTRO
// ======================================================

app.get('/register', (req, res) => {
    res.render('register', { error: null, title: 'Registro' });
});

app.post('/register', async (req, res) => {
  try {
    const { username, email, password, fecha_nacimiento, genero, telefono } = req.body;
    
    if (!username || !email || !password) {
      return res.status(400).render('register', { error: 'Completa todos los campos.', title: 'Registro' });
    }
    
    const hashed = await bcrypt.hash(password, 10);

    const sql = `INSERT INTO users (username, email, password, fecha_nacimiento, genero, telefono) 
                 VALUES (?, ?, ?, ?, ?, ?)`;

    db.query(sql, [username, email, hashed, fecha_nacimiento, genero, telefono], (err, result) => {
      if (err) {
        let message = 'Error al crear usuario.';
        if (err.message.includes('UNIQUE')) message = 'Usuario o email ya existe.';
        return res.status(400).render('register', { error: message, title: 'Registro' });
      }

      req.session.user = { id: result.insertId, username, email };
      res.redirect('/');
    });

  } catch (e) {
    res.status(500).render('register', { error: 'Error del servidor', title: 'Registro' });
  }
});


// ======================================================
//  RUTAS DE LOGIN
// ======================================================

app.get('/login', (req, res) => {
    res.render('login', { error: null, title: 'Login' });
});

app.post('/login', (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).render('login', { error: 'Completa todos los campos.', title: 'Login' });
  }

  const sql = `SELECT * FROM users WHERE email = ?`;

  db.query(sql, [email], async (err, results) => {
    if (err) {
      return res.status(500).render('login', { error: 'Error del servidor', title: 'Login' });
    }

    if (results.length === 0) {
      return res.status(400).render('login', { error: 'Email o contraseña incorrecta', title: 'Login' });
    }

    const user = results[0];
    const match = await bcrypt.compare(password, user.password);

    if (!match) {
      return res.status(400).render('login', { error: 'Email o contraseña incorrecta', title: 'Login' });
    }

    // El rol viene de la DB (columna 'role')
    req.session.user = { id: user.id, username: user.username, email: user.email, role: user.role };
    res.redirect('/');
  });
});

// ======================================================
// LOGOUT
// ======================================================

app.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/');
});


app.listen(3000, () => console.log('Servidor corriendo en http://localhost:3000'));
