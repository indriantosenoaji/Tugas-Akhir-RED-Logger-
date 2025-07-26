document.addEventListener("DOMContentLoaded", () => {
  if (sessionStorage.getItem("isLoggedIn") === "true") {
    window.location.href = "/index.html";
  }

  const loginForm = document.getElementById("loginForm");
  const errorMessage = document.getElementById("errorMessage");
  const loginButton = loginForm.querySelector(".btn-login");

  const inputs = loginForm.querySelectorAll("input");
  inputs.forEach((input) => {
    input.addEventListener("input", () => {
      errorMessage.textContent = "";
    });
  });

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    errorMessage.textContent = "";
    loginButton.classList.add("loading");
    loginButton.disabled = true;

    const email = document.getElementById("email").value;
    const password = document.getElementById("password").value;

    await new Promise((resolve) => setTimeout(resolve, 800));

    if (email === "admin@redlogger.com" && password === "password") {
      sessionStorage.setItem("isLoggedIn", "true");

      loginButton.classList.remove("loading");
      loginButton.innerHTML = "<span>✓ Berhasil!</span>";
      loginButton.style.background =
        "linear-gradient(135deg, #10b981 0%, #059669 100%)";

      setTimeout(() => {
        window.location.href = "/welcome.html";
      }, 1000);
    } else {
      loginButton.classList.remove("loading");
      loginButton.disabled = false;

      errorMessage.textContent =
        "Email atau password salah. Silakan coba lagi.";
      errorMessage.style.animation = "shake 0.5s ease-in-out";

      setTimeout(() => {
        errorMessage.style.animation = "";
      }, 500);
    }
  });
});

const style = document.createElement("style");
style.textContent = `
    @keyframes shake {
        0%, 100% { transform: translateX(0); }
        25% { transform: translateX(-5px); }
        75% { transform: translateX(5px); }
    }
`;
document.head.appendChild(style);
