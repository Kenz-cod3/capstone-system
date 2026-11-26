import api from "./api";

export const login = async (data: {
  email: string;
  password: string;
  remember: boolean;
}) => {
  const res = await api.post("/auth/mobile/login", data);
  return res.data;
};

export const register = async (data: any) => {
  const res = await api.post("/auth/register", data);
  return res.data;
};
