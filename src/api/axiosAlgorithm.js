import axios from 'axios';

// Dịch vụ lập lịch (Algorithm Server). Đặt VITE_SCHEDULING_BASE_URL (kết thúc bằng "/") để ghi đè,
// ví dụ khi chạy dịch vụ ở máy local.
const BASE_URL = import.meta.env.VITE_SCHEDULING_BASE_URL || 'https://wms-slap-algorithm.onrender.com/api/';

const axiosAlgorithm = axios.create ({
    baseURL: BASE_URL,
    headers : {
      'Content-Type' : 'application/json',
    },
});

// Interceptors

// Add a request interceptor
axiosAlgorithm.interceptors.request.use(function (config) {
    // Do something before request is sent
    return config;
  }, function (error) {
    // Do something with request error
    return Promise.reject(error);
  });

// Add a response interceptor
axiosAlgorithm.interceptors.response.use(function (response) {
    // Any status code that lie within the range of 2xx cause this function to trigger
    // Do something with response data
    return response.data;
  }, function (error) {
    // Any status codes that falls outside the range of 2xx cause this function to trigger
    // Do something with response error
    return Promise.reject(error);
  });

export default axiosAlgorithm;