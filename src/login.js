document.addEventListener("DOMContentLoaded", () => {
    if (sessionStorage.getItem('isLoggedIn') === 'true') {
        window.location.href = '/index.html';
    }

    const loginForm = document.getElementById("loginForm");
    const errorMessage = document.getElementById("errorMessage");

    loginForm.addEventListener("submit", (e) => {
        e.preventDefault();

        const email = document.getElementById("email").value;
        const password = document.getElementById("password").value;

        if (email === "admin@redlogger.com" && password === "password") {
            sessionStorage.setItem('isLoggedIn', 'true');
            window.location.href = "/welcome.html";
        } else {
            errorMessage.textContent = "Email atau password salah.";
        }
    });
});
