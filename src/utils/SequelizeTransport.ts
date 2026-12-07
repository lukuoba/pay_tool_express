import Transport from 'winston-transport';
import Log from '../models/log';

export default class SequelizeTransport extends Transport {
  constructor(opts?: Transport.TransportStreamOptions) {
    super(opts);
  }

  log(info: any, callback: () => void) {
    setImmediate(() => {
      this.emit('logged', info);
    });

    const { level, message, ...meta } = info;

    Log.create({
      level,
      message,
      meta: JSON.stringify(meta),
      timestamp: new Date(),
    })
      .then(() => {
        callback();
      })
      .catch((err: any) => {
        // Fallback to console if DB logging fails to avoid crashing the app
        console.error('Error saving log to database:', err);
        callback();
      });
  }
}
