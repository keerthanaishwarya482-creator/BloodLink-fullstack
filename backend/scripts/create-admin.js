#!/usr/bin/env node
/**
 * One-time first administrator bootstrap.
 * Run locally with: npm run admin:create
 * This script never accepts credentials as command-line arguments and never
 * prints passwords, hashes, connection strings, or other secrets.
 */
const readline = require('node:readline');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { connectDatabase } = require('../src/database');
const User = require('../src/models/User');
const { ADMIN_OWNER_EMAIL } = require('../src/config/adminOwner');

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(question, (answer) => {
    rl.close();
    resolve(answer.trim());
  }));
}

function askHidden(question) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
    return Promise.reject(new Error('Run this command in an interactive terminal so the password can be entered securely.'));
  }

  return new Promise((resolve, reject) => {
    const input = process.stdin;
    let value = '';
    process.stdout.write(question);
    input.setRawMode(true);
    input.setEncoding('utf8');
    input.resume();

    const cleanup = () => {
      input.removeListener('data', onData);
      input.setRawMode(false);
      input.pause();
      process.stdout.write('\n');
    };

    const onData = (chunk) => {
      for (const character of chunk) {
        if (character === '\u0003') {
          cleanup();
          reject(new Error('Administrator setup cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          cleanup();
          resolve(value);
          return;
        }
        if (character === '\u007f' || character === '\b') {
          value = value.slice(0, -1);
          process.stdout.write('\b \b');
          continue;
        }
        if (character >= ' ') {
          value += character;
          process.stdout.write('*');
        }
      }
    };

    input.on('data', onData);
  });
}

function validateInputs(name, email, password, confirmation) {
  if (name.length < 2 || name.length > 100 || !/\p{L}/u.test(name)) {
    throw new Error('Name must be 2-100 characters and contain at least one letter.');
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Enter a valid email address.');
  }
  if (Array.from(password).length < 8 || Buffer.byteLength(password, 'utf8') > 72 ||
      !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    throw new Error('Password must contain at least 8 characters, a letter and a number, and use no more than 72 UTF-8 bytes.');
  }
  if (password !== confirmation) {
    throw new Error('The passwords do not match.');
  }
}

async function main() {
  let lockAcquired = false;
  const lockCollectionName = 'bloodlink_admin_bootstrap_locks';
  try {
    await connectDatabase();

    if (await User.exists({ role: 'ADMIN' })) {
      throw new Error('An ADMIN account already exists. This first-admin setup command can only be used once.');
    }

    console.log('Create the first BloodLink administrator. This is a local, one-time operation.');
    const name = await ask('Administrator name: ');
    const email = (await ask('Administrator email: ')).toLowerCase();
    const password = await askHidden('Administrator password (input hidden): ');
    const confirmation = await askHidden('Confirm password (input hidden): ');
    validateInputs(name, email, password, confirmation);

    if (email !== ADMIN_OWNER_EMAIL) {
      throw new Error(`The only permitted administrator email is ${ADMIN_OWNER_EMAIL}.`);
    }

    if (await User.exists({ email })) {
      throw new Error('An account with this email already exists. Use a new email for the first administrator.');
    }

    // A unique lock prevents two simultaneous bootstrap processes from both
    // creating the first administrator.
    const lockCollection = mongoose.connection.collection(lockCollectionName);
    await lockCollection.insertOne({
      _id: 'initial-admin',
      email,
      createdAt: new Date(),
    });
    lockAcquired = true;

    if (await User.exists({ role: 'ADMIN' })) {
      throw new Error('An ADMIN account was created concurrently. No new administrator was added.');
    }
    if (await User.exists({ email })) {
      throw new Error('An account with this email already exists. No administrator was added.');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const admin = await User.create({
      name,
      email,
      passwordHash,
      role: 'ADMIN',
      status: 'ACTIVE',
      emailVerified: false,
    });

    console.log(`First administrator created successfully for ${admin.email}.`);
    console.log('Keep the account credentials private. Open the frontend /admin page to sign in.');
    lockAcquired = false; // Keep the one-time lock permanently after success.
  } catch (error) {
    if (lockAcquired) {
      try {
        await mongoose.connection.collection(lockCollectionName).deleteOne({ _id: 'initial-admin' });
      } catch {
        // If cleanup fails, an operator must inspect the bootstrap lock before retrying.
      }
    }
    console.error(`[admin:create] ${error.message}`);
    process.exitCode = 1;
  } finally {
    try {
      await mongoose.disconnect();
    } catch {
      process.exitCode = 1;
    }
  }
}

if (require.main === module) {
  main();
}

module.exports = { validateInputs };
