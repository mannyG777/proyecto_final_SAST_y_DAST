// validate.js: validación sencilla en cliente
document.addEventListener('DOMContentLoaded', () => {
  const register = document.getElementById('registerForm');
  if (register) {
    register.addEventListener('submit', (e) => {
      const p = register.password?.value || register.querySelector('[name=password]').value;
      if (p.length < 6) {
        e.preventDefault();
        alert('La contraseña debe tener al menos 6 caracteres.');
      }
      // Puedes agregar verificación de email, coincidencia de contraseña, etc.
    });
  }

  const login = document.getElementById('loginForm');
  if (login) {
    login.addEventListener('submit', (e) => {
      // Por ejemplo no dejar email vacío (HTML5 ya lo hace)
      const email = login.querySelector('[name=email]').value;
      if (!email) {
        e.preventDefault();
        alert('Ingresa un email válido.');
      }
    });
  }
});
