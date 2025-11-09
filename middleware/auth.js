const jwt = require('jsonwebtoken');
require('dotenv').config();


module.exports = function (req, res, next) {
    // Try to get token from Authorization header
    let token = req.header('Authorization');
    
    // Remove 'Bearer ' prefix if present
    if (token && token.startsWith('Bearer ')) {
        token = token.substring(7);
    }
    
    if (!token) {
        return res.status(401).json({ msg: 'No token, authorization denied' });
    }
    
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key-change-in-production');
        req.user = { userId: decoded.userId };
        next();
    } catch (err) {
        return res.status(401).json({ msg: 'Token is not valid' });
    }
};