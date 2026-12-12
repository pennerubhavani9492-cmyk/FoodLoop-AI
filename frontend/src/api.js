
import axios from "axios";

const API = axios.create({
  baseURL: "http://127.0.0.1:8000",
  headers: {
    "Content-Type": "application/json"
  }
});

API.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("foodloop_token");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

export const registerUser = async (userData) => {
  const response = await API.post("/register", userData);
  return response.data;
};

export const loginUser = async (loginData) => {
  const response = await API.post("/login", loginData);
  return response.data;
};

export const createDonation = async (donationData) => {
  const response = await API.post("/donations", donationData);
  return response.data;
};

export const getMyDonations = async () => {
  const response = await API.get("/donations/mine");
  return response.data;
};

export const getDonations = async () => {
  const response = await API.get("/donations");
  return response.data;
};

export default API;
