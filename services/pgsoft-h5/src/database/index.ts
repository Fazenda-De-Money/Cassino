import mysql, { PoolOptions } from 'mysql2';
import logger from '../logger'

import 'dotenv/config'

const access: PoolOptions = {
    host: process.env.DB_HOST,
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    // MySQL 8 usa caching_sha2_password; por TCP sem TLS o mysql2 exige a
    // chave pública do servidor para autenticar (erro
    // PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED). Loopback, então o risco é nulo.
    allowPublicKeyRetrieval: true
}

const pool = mysql.createPool(access);
const promisePool = pool.promise();

pool.getConnection((err, con) => {
    try {
        if (con) {
            con.release();
            logger.info(`Conexão Estabelicida com sucesso`);
        }
    }
    catch (err) {
        logger.error(`MySQL error. ${err}`);
    }
});
export default promisePool;