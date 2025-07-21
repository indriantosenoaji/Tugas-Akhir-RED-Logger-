document.addEventListener("DOMContentLoaded", () => {
  if (sessionStorage.getItem("isLoggedIn") === "true") {
    window.location.href = "/index.html";
  }

  const loginForm = document.getElementById("loginForm");
  const errorMessage = document.getElementById("errorMessage");
  const loginButton = loginForm.querySelector(".btn-login");

  // Clear error message when user starts typing
  const inputs = loginForm.querySelectorAll("input");
  inputs.forEach((input) => {
    input.addEventListener("input", () => {
      errorMessage.textContent = "";
    });
  });

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    // Clear previous error
    errorMessage.textContent = "";

    // Add loading state
    loginButton.classList.add("loading");
    loginButton.disabled = true;

    const email = document.getElementById("email").value;
    const password = document.getElementById("password").value;

    // Simulate network delay for better UX
    await new Promise((resolve) => setTimeout(resolve, 800));

    if (email === "admin@redlogger.com" && password === "password") {
      sessionStorage.setItem("isLoggedIn", "true");

      // Success animation before redirect
      loginButton.classList.remove("loading");
      loginButton.innerHTML = "<span>✓ Berhasil!</span>";
      loginButton.style.background =
        "linear-gradient(135deg, #10b981 0%, #059669 100%)";

      setTimeout(() => {
        window.location.href = "/welcome.html";
      }, 1000);
    } else {
      // Remove loading state
      loginButton.classList.remove("loading");
      loginButton.disabled = false;

      // Show error with animation
      errorMessage.textContent =
        "Email atau password salah. Silakan coba lagi.";
      errorMessage.style.animation = "shake 0.5s ease-in-out";

      // Reset animation
      setTimeout(() => {
        errorMessage.style.animation = "";
      }, 500);
    }
  });
});

// Add shake animation for error message
const style = document.createElement("style");
style.textContent = `
    @keyframes shake {
        0%, 100% { transform: translateX(0); }
        25% { transform: translateX(-5px); }
        75% { transform: translateX(5px); }
    }
`;
document.head.appendChild(style);
