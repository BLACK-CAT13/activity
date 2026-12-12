import React from 'react';
import * as ReactDOM from 'react-dom/client';
// The approved prototype used the UMD globals. Supply the modern package equivalents.
Object.assign(window,{React,ReactDOM});
require('./app.tsx');
