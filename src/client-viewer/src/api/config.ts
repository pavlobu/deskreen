const hostname =
	typeof window !== 'undefined' && window.location.hostname
		? window.location.hostname
		: 'localhost';
const protocol =
	typeof window !== 'undefined' && window.location.protocol === 'https:'
		? 'https'
		: 'http';
const parsedPort =
	typeof window !== 'undefined' && window.location.port
		? Number.parseInt(window.location.port, 10)
		: 3131;
const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3131;

export default {
	host: hostname,
	port,
	protocol,
};
