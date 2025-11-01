import axios from 'axios';
import { MEET_BACKEND_URL } from '@/config/env';

export const MEET_API = axios.create({
  baseURL: MEET_BACKEND_URL,
});

export const createMeeting = async (hostName) => {
  const { data } = await MEET_API.post('/api/meetings', { hostName });
  return data; // { code, joinUrl }
};

export const getMeeting = async (code) => {
  const { data } = await MEET_API.get(`/api/meetings/${code}`);
  return data;
};

export const setMeetingLock = async (code, locked) => {
  const { data } = await MEET_API.post(`/api/meetings/${code}/lock`, { locked });
  return data;
};

export const joinMeeting = async (code, { name, role }) => {
  const { data } = await MEET_API.post(`/api/meetings/${code}/join`, { name, role });
  return data;
};
