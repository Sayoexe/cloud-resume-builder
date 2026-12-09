(() => {
  const NAME_PATTERN = /^[A-Za-z]+(?: +[A-Za-z]+)*$/;
  const EYE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
  const EYE_OFF_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 3 18 18"></path><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"></path><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7s-1.1 2.2-3.1 3.8"></path><path d="M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7a10.7 10.7 0 0 0 4.1-.8"></path></svg>';

  const profileForm = document.getElementById("account-profile-form");
  const passwordForm = document.getElementById("account-password-form");
  const deleteForm = document.getElementById("delete-account-form");
  const deleteDialog = document.getElementById("delete-account-dialog");
  const profileStatus = document.getElementById("account-profile-status");
  const passwordStatus = document.getElementById("account-password-status");
  const deleteStatus = document.getElementById("delete-account-status");

  function setStatus(element, message, type = "") {
    element.className = `account-status${type ? ` ${type}` : ""}`;
    element.textContent = message;
  }

  function setPasswordVisibility(button, visible) {
    const input = document.getElementById(button.getAttribute("aria-controls"));
    input.type = visible ? "text" : "password";
    button.setAttribute("aria-pressed", String(visible));
    button.setAttribute(
      "aria-label",
      `${visible ? "Hide" : "Show"} ${input.labels[0].textContent.toLowerCase()}`
    );
    button.innerHTML = visible ? EYE_OFF_ICON : EYE_ICON;
  }

  document.querySelectorAll("[data-password-toggle]").forEach((button) => {
    setPasswordVisibility(button, false);
    button.addEventListener("click", () => {
      setPasswordVisibility(button, button.getAttribute("aria-pressed") !== "true");
    });
  });

  async function loadProfile() {
    const saveButton = document.getElementById("save-profile-button");
    saveButton.disabled = true;
    try {
      const result = await apiRequest("/account/profile");
      document.getElementById("account-name").value = result.profile.name || "";
      document.getElementById("account-email").value = result.profile.email || "";
      if (result.deletionPending) {
        profileForm.dataset.deletionPending = "true";
        [...profileForm.elements, ...passwordForm.elements].forEach((field) => {
          field.disabled = true;
        });
        openDeleteButton.textContent = "Retry account deletion";
        setStatus(
          profileStatus,
          "Account deletion is still in progress. Retry below to finish removing your account.",
          "error"
        );
      }
    } catch (error) {
      setStatus(profileStatus, error.message || "Could not load your account details.", "error");
      if (error.status === 401) {
        localStorage.removeItem("currentUser");
        window.location.replace("login.html");
      }
    } finally {
      if (profileForm.dataset.deletionPending !== "true") {
        saveButton.disabled = false;
      }
    }
  }

  profileForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (profileForm.dataset.submitting === "true") return;
    const nameField = document.getElementById("account-name");
    const name = nameField.value.trim();
    if (!NAME_PATTERN.test(name) || name.length > 120) {
      setStatus(profileStatus, "Enter a full name using English letters and spaces only.", "error");
      nameField.focus();
      return;
    }

    const button = document.getElementById("save-profile-button");
    profileForm.dataset.submitting = "true";
    button.disabled = true;
    setStatus(profileStatus, "");
    try {
      const result = await apiRequest("/account/profile", "PUT", { name });
      nameField.value = result.profile.name;
      const currentUser = JSON.parse(localStorage.getItem("currentUser") || "null");
      if (currentUser) {
        currentUser.name = result.profile.name;
        localStorage.setItem("currentUser", JSON.stringify(currentUser));
      }
      setStatus(profileStatus, "Your profile has been updated.", "success");
    } catch (error) {
      setStatus(profileStatus, error.message || "Could not update your profile.", "error");
    } finally {
      profileForm.dataset.submitting = "false";
      button.disabled = false;
    }
  });

  passwordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (passwordForm.dataset.submitting === "true") return;
    const currentPassword = document.getElementById("current-password");
    const newPassword = document.getElementById("new-password");
    const confirmPassword = document.getElementById("confirm-password");
    if (!currentPassword.value || !newPassword.value || !confirmPassword.value) {
      setStatus(passwordStatus, "Complete all password fields.", "error");
      return;
    }
    if (Array.from(newPassword.value).length < 8) {
      setStatus(passwordStatus, "Your new password must contain at least 8 characters.", "error");
      newPassword.focus();
      return;
    }
    if (newPassword.value !== confirmPassword.value) {
      setStatus(passwordStatus, "The new password and confirmation do not match.", "error");
      confirmPassword.focus();
      return;
    }

    const button = document.getElementById("change-password-button");
    passwordForm.dataset.submitting = "true";
    button.disabled = true;
    setStatus(passwordStatus, "");
    try {
      const result = await apiRequest("/account/password", "PUT", {
        currentPassword: currentPassword.value,
        newPassword: newPassword.value,
        confirmPassword: confirmPassword.value
      });
      const currentUser = JSON.parse(localStorage.getItem("currentUser") || "null");
      if (currentUser && typeof result.sessionToken === "string") {
        currentUser.sessionToken = result.sessionToken;
        localStorage.setItem("currentUser", JSON.stringify(currentUser));
      }
      passwordForm.reset();
      document.querySelectorAll("#account-password-form [data-password-toggle]").forEach((toggle) => {
        setPasswordVisibility(toggle, false);
      });
      setStatus(passwordStatus, "Your password has been updated.", "success");
    } catch (error) {
      setStatus(passwordStatus, error.message || "Could not update your password.", "error");
    } finally {
      passwordForm.dataset.submitting = "false";
      button.disabled = false;
    }
  });

  const openDeleteButton = document.getElementById("open-delete-account");
  const cancelDeleteButton = document.getElementById("cancel-delete-account");
  const confirmDeleteButton = document.getElementById("confirm-delete-account");

  openDeleteButton.addEventListener("click", () => {
    deleteForm.reset();
    deleteForm.querySelectorAll("[data-password-toggle]").forEach((toggle) => {
      setPasswordVisibility(toggle, false);
    });
    setStatus(deleteStatus, "");
    deleteDialog.showModal();
    document.getElementById("delete-account-password").focus();
  });

  cancelDeleteButton.addEventListener("click", () => deleteDialog.close());
  deleteDialog.addEventListener("click", (event) => {
    if (event.target === deleteDialog) deleteDialog.close();
  });
  deleteDialog.addEventListener("close", () => {
    if (deleteForm.dataset.submitting !== "true") {
      deleteForm.reset();
      deleteForm.querySelectorAll("[data-password-toggle]").forEach((toggle) => {
        setPasswordVisibility(toggle, false);
      });
      setStatus(deleteStatus, "");
    }
  });

  deleteForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (deleteForm.dataset.submitting === "true") return;
    const currentPassword = document.getElementById("delete-account-password").value;
    const confirmation = document.getElementById("delete-account-confirmation").value;
    if (!currentPassword) {
      setStatus(deleteStatus, "Enter your current password to continue.", "error");
      document.getElementById("delete-account-password").focus();
      return;
    }
    if (confirmation !== "DELETE") {
      setStatus(deleteStatus, "Type DELETE exactly to confirm account deletion.", "error");
      document.getElementById("delete-account-confirmation").focus();
      return;
    }

    deleteForm.dataset.submitting = "true";
    confirmDeleteButton.disabled = true;
    cancelDeleteButton.disabled = true;
    confirmDeleteButton.textContent = "Deleting account...";
    setStatus(deleteStatus, "");
    try {
      await apiRequest("/account", "DELETE", { currentPassword, confirmation });
      localStorage.removeItem("currentUser");
      localStorage.removeItem("all_resumes");
      localStorage.removeItem("public_resumes_cache");
      setStatus(deleteStatus, "Your account has been deleted. Redirecting to sign in...", "success");
      await new Promise((resolve) => window.setTimeout(resolve, 1400));
      window.location.replace("login.html");
    } catch (error) {
      setStatus(deleteStatus, error.message || "Account deletion did not finish. You can retry from this page.", "error");
      deleteForm.dataset.submitting = "false";
      confirmDeleteButton.disabled = false;
      cancelDeleteButton.disabled = false;
      confirmDeleteButton.textContent = "Permanently delete account";
    }
  });

  loadProfile();
})();
