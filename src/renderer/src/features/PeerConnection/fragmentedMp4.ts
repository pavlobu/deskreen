// Single-track fragmented MP4, adapted from the Deskreen Pro viewer for CE's H.264 socket fallback.

type Bytes = Uint8Array<ArrayBuffer>;

const ascii = (value: string): Bytes =>
	Uint8Array.from(value, (char) => char.charCodeAt(0));
const zero = (length: number): Bytes => new Uint8Array(length);
const words = (...values: number[]): Bytes => {
	const bytes = zero(values.length * 4);
	const view = new DataView(bytes.buffer);
	values.forEach((value, index) => view.setUint32(index * 4, value));
	return bytes;
};

export function joinMp4(...parts: Bytes[]): Bytes {
	const result = zero(parts.reduce((size, part) => size + part.length, 0));
	let offset = 0;
	for (const part of parts) {
		result.set(part, offset);
		offset += part.length;
	}
	return result;
}

function box(type: string, ...parts: Bytes[]): Bytes {
	return joinMp4(
		words(8 + parts.reduce((size, part) => size + part.length, 0)),
		ascii(type),
		...parts,
	);
}

const matrix = words(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
export const MP4_TIMESCALE = 1_000_000;

export function makeMp4Initialization(
	width: number,
	height: number,
	config: Bytes,
): Bytes {
	const entry = 'avc1';
	const configuration = 'avcC';
	const ftyp = box(
		'ftyp',
		ascii('iso6'),
		words(1),
		ascii(`isomiso6${entry}mp41`),
	);
	const mvhd = box(
		'mvhd',
		words(0, 0, 0, MP4_TIMESCALE, 0, 0x10000, 0x01000000),
		zero(8),
		matrix,
		zero(24),
		words(2),
	);
	const tkhd = box(
		'tkhd',
		words(7, 0, 0, 1, 0, 0),
		zero(16),
		matrix,
		words(width << 16, height << 16),
	);
	const mdhd = box('mdhd', words(0, 0, 0, MP4_TIMESCALE, 0, 0x55c40000));
	const hdlr = box('hdlr', words(0, 0), ascii('vide'), zero(13));
	const sample = box(
		entry,
		words(0, 1, 0, 0, 0, 0, (width << 16) | height, 0x00480000, 0x00480000, 0),
		Uint8Array.of(0, 1),
		zero(32),
		Uint8Array.of(0, 24, 255, 255),
		box(configuration, config),
	);
	const stbl = box(
		'stbl',
		box('stsd', words(0, 1), sample),
		box('stts', words(0, 0)),
		box('stsc', words(0, 0)),
		box('stsz', words(0, 0, 0)),
		box('stco', words(0, 0)),
	);
	const dinf = box('dinf', box('dref', words(0, 1), box('url ', words(1))));
	const minf = box('minf', box('vmhd', words(1, 0, 0)), dinf, stbl);
	const trak = box('trak', tkhd, box('mdia', mdhd, hdlr, minf));
	return joinMp4(
		ftyp,
		box('moov', mvhd, trak, box('mvex', box('trex', words(0, 1, 1, 0, 0, 0)))),
	);
}

export function makeMp4Fragment(
	sequence: number,
	time: number,
	duration: number,
	key: boolean,
	sample: Bytes,
): Bytes {
	const mfhd = box('mfhd', words(0, sequence));
	const tfhd = box('tfhd', words(0x20000, 1));
	const tfdt = box(
		'tfdt',
		words(0x01000000, Math.floor(time / 0x100000000), time >>> 0),
	);
	const offset = 8 + mfhd.length + 8 + tfhd.length + tfdt.length + 32 + 8;
	const trun = box(
		'trun',
		words(
			0x701,
			1,
			offset,
			duration,
			sample.length,
			key ? 0x02000000 : 0x01010000,
		),
	);
	return joinMp4(
		box('moof', mfhd, box('traf', tfhd, tfdt, trun)),
		box('mdat', sample),
	);
}
