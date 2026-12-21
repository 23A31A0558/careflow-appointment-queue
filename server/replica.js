import { MongoMemoryReplSet } from 'mongodb-memory-server-core'
export const replica = (dbPath) =>
  MongoMemoryReplSet.create({
    binary: {
      version: '7.0.24',
      os:
        process.platform === 'linux' && process.arch === 'x64'
          ? { os: 'linux', dist: 'debian', release: '12' }
          : undefined,
    },
    replSet: {
      count: 1,
      args: process.platform === 'win32' ? [] : ['--nounixsocket'],
      storageEngine: 'wiredTiger',
    },
    instanceOpts: dbPath ? [{ dbPath, port: 27417 }] : [],
  })
