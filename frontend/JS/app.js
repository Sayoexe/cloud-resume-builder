const API_BASE_URL = "https://ph3hucq54e.execute-api.ap-south-1.amazonaws.com/prod";
const API_KEY = "Gkas5cuiM4qBlSfYhMn588Yai4m7i5k2eMKHf7kg";
async function apiRequest(endpoint, method = "GET", body = null) {
  const options = {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-api-key": API_KEY
    }
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, options);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || data.message || "Request failed");
  }
  return data;
}